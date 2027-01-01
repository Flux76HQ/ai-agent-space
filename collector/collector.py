"""AI Agent Space collector. Runs as the same Unix user as Hermes."""

import argparse
import configparser
import fcntl
import json
import logging
import os
import re
import select
import signal
import socket
import time
from concurrent.futures import ThreadPoolExecutor
from pathlib import Path
from threading import Event

from delivery import Endpoint, Outbox, delay, deliver
from office import Office
from usage import usage_snapshot

STATE = Path.home() / ".local/state/ai-agent-space"
CONFIG = Path.home() / ".config/ai-agent-space"
logger = logging.getLogger("space.collector")


def settings():
    config = configparser.ConfigParser(interpolation=None)
    with (CONFIG / "config.ini").open(encoding="utf-8") as f:
        config.read_file(f)
    cfg = config["collector"]
    source = cfg["source_id"]
    if not re.fullmatch(r"[A-Za-z0-9_.-]{1,96}", source):
        raise ValueError("Invalid source_id")
    token = CONFIG / "token"
    if token.is_symlink() or token.stat().st_mode & 0o077 or token.stat().st_uid != os.getuid():
        raise PermissionError("The token file must be owned by the service user with mode 0600")
    endpoint = Endpoint(cfg["origin"], token.read_text().strip(), cfg.get("ca_file"))
    home = Path(cfg.get("hermes_home", "~/.hermes")).expanduser().absolute()
    kanban = Path(cfg.get("kanban", str(home / "kanban.db"))).expanduser().absolute()
    sections = dict(config)
    office = Office(home, kanban, sections.get("names", {}), sections.get("roles", {}))
    return source, endpoint, office


def run(source, endpoint, office):
    STATE.mkdir(mode=0o700, parents=True, exist_ok=True)
    if STATE.is_symlink() or STATE.stat().st_mode & 0o077 or STATE.stat().st_uid != os.getuid():
        raise PermissionError("Collector state directory must be private (0700)")
    lock = (STATE / "worker.lock").open("a")
    fcntl.flock(lock, fcntl.LOCK_EX | fcntl.LOCK_NB)
    outbox = Outbox(STATE / "outbox.sqlite", source)
    path = STATE / "observer.sock"
    path.unlink(missing_ok=True)
    stopping = Event()

    def stop(*_):
        stopping.set()

    signal.signal(signal.SIGTERM, stop)
    signal.signal(signal.SIGINT, stop)
    try:
        with (
            socket.socket(socket.AF_UNIX, socket.SOCK_DGRAM) as inbox,
            ThreadPoolExecutor(max_workers=3) as pool,
        ):
            inbox.bind(str(path))
            inbox.setblocking(False)
            next_scan = next_rooms = next_beat = retry_at = failures = 0
            upload = beat = through = None
            usage = None
            next_usage = 0
            while not stopping.is_set():
                now = time.monotonic()
                if now >= next_scan:
                    outbox.enqueue(office.scan(time.time()))
                    next_scan = now + 15
                    next_rooms = now + 1
                elif now >= next_rooms:
                    outbox.enqueue(office.refresh_meetings(time.time()))
                    next_rooms = now + 1
                if usage and usage.done():
                    try:
                        snapshot = usage.result()
                    except (OSError, ValueError, OverflowError) as error:
                        logger.warning("Usage scan unavailable (%s)", type(error).__name__)
                    else:
                        outbox.enqueue([snapshot])
                    usage = None
                if usage is None and now >= next_usage and office.observing:
                    usage = pool.submit(usage_snapshot, office.home, time.time(), stopping)
                    next_usage = now + 30
                if now >= next_beat and (beat is None or beat.done()):
                    if beat:
                        beat.result()
                    beat = pool.submit(deliver, endpoint, outbox.heartbeat(office.observing))
                    next_beat = now + 15
                if upload and upload.done():
                    if upload.result():
                        outbox.acknowledge(through)
                        failures = 0
                    else:
                        failures += 1
                        retry_at = now + delay(failures)
                    upload = None
                if upload is None and outbox.size and now >= retry_at:
                    through, batch = outbox.batch()
                    upload = pool.submit(deliver, endpoint, batch)
                if select.select([inbox], [], [], 0.1)[0]:
                    pending = []
                    for _ in range(128):
                        try:
                            packet = inbox.recv(2048)
                        except BlockingIOError:
                            break
                        try:
                            pending.extend(office.observe(json.loads(packet), time.time()))
                        except (ValueError, TypeError, OverflowError, RecursionError):
                            logger.warning("Malformed local observation rejected")
                    outbox.enqueue(pending)
    finally:
        outbox.db.close()
        path.unlink(missing_ok=True)
        lock.close()


if __name__ == "__main__":
    os.umask(0o077)
    logging.basicConfig(level=logging.INFO, format="%(levelname)s %(message)s")
    parser = argparse.ArgumentParser()
    parser.add_argument(
        "--check", action="store_true", help="Check local discovery and HTTPS with an empty batch"
    )
    args = parser.parse_args()
    try:
        source, endpoint, office = settings()
    except (configparser.Error, KeyError, ValueError, OSError) as error:
        logger.error(
            "Check collector/config.ini, TLS and token file permissions (%s)", type(error).__name__
        )
        raise SystemExit(1) from None
    if args.check:
        office.scan(time.time())
        print(f"Discovered {len(office.people)} profiles and {len(office.cards)} cards")
        try:
            usage = usage_snapshot(office.home, time.time())[2]
            measured = sum("periods" in item for item in usage["agents"])
            print(f"Usage: {measured} profiles with counters; {len(usage['limits'])} account reports")
        except (OSError, ValueError, OverflowError) as error:
            logger.warning("Usage scan unavailable (%s)", type(error).__name__)
        print(
            f"Hosted Group Chat stores: {len(office.meetings.paths)}; active local participants: {len(office.meetings.active)}"
        )
        if not office.observing or not deliver(endpoint, b"[]"):
            raise SystemExit(1)
        print("Token accepted over verified HTTPS; no events written")
    else:
        run(source, endpoint, office)
