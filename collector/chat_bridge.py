"""Optional, outbound-only owner chat relay. Never imported by the observer."""

import configparser
import http.client
import json
import logging
import os
import re
import sys
import time
from pathlib import Path
from uuid import UUID

from delivery import Endpoint

CONFIG = Path.home() / ".config/ai-agent-space"
FAILURES = (OSError, http.client.HTTPException, ValueError, RecursionError)
SENSITIVE = re.compile(
    r"(?i)\b(?:bearer|authorization|api[ _-]?key|password|wachtwoord|access[ _-]?token|"
    r"cookie|private[ _-]?key|secret)\s*[:= ]|-----BEGIN|(?:gh[pousr]_|github_pat_|glpat-|"
    r"sk-[a-z0-9_-]{12}|xox[baprs]-|AKIA|ASIA)|(?-i:\b[A-Z][A-Z0-9_]*\s*=)|"
    r"\b[a-f0-9]{48,}\b|://[^/\s]+:[^/\s]+@"
)


def private_key(filename):
    path = CONFIG / filename
    if path.is_symlink() or path.stat().st_mode & 0o077 or path.stat().st_uid != os.getuid():
        raise PermissionError("Expected a private service key")
    key = path.read_text().strip()
    if not key or not key.isascii() or not key.isprintable() or " " in key:
        raise ValueError("Invalid service key")
    return key


def exchange(connection, path, token, data, headers=None):
    try:
        connection.request(
            "GET" if data is None else "POST", path,
            None if data is None else json.dumps(data).encode(),
            {"Authorization": "Bearer " + token, "Content-Type": "application/json", **(headers or {})},
        )
        response = connection.getresponse()
        if response.status != 200:
            logging.warning("HTTP %d on %s", response.status, path)
            raise ValueError("Request not confirmed")
        raw = response.read(1_048_577)
        if len(raw) > 1_048_576:
            raise ValueError("Reply too large")
        value = json.loads(raw)
        if not isinstance(value, dict):
            raise ValueError("Unexpected response")
        return value
    finally:
        connection.close()


def portal(endpoint, data):
    conn = http.client.HTTPSConnection(endpoint.host, endpoint.port, timeout=20, context=endpoint.context)
    return exchange(conn, "/api/v1/chat/bridge", endpoint.token, data)


def ask(job, port, key, bridge_token):
    ident, thread, text = job.get("id"), job.get("thread"), job.get("text")
    if not all(isinstance(v, str) and str(UUID(v)) == v for v in (ident, thread)):
        raise ValueError("Invalid portal identifiers")
    if not isinstance(text, str) or not text.strip() or len(text) > 4000:
        raise ValueError("Invalid portal message")
    result = {"id": ident, "status": "unknown"}
    try:
        response = exchange(
            http.client.HTTPConnection("127.0.0.1", port, timeout=600),
            "/v1/chat/completions", key,
            {"model": "hermes-agent", "stream": False, "messages": [{"role": "user", "content": text}]},
            {"X-Hermes-Session-Id": "space-" + thread, "Idempotency-Key": ident},
        )
        choice = response["choices"][0]
        reason = choice["finish_reason"]
        if reason in ("error", "cancelled"):
            return {"id": ident, "status": "failed"}
        message = choice["message"]
        reply = message["content"]
        if reason not in ("stop", "length") or message["role"] != "assistant":
            return result
        if not isinstance(reply, str) or not reply.strip():
            return result
        if SENSITIVE.search(reply) or key in reply or bridge_token in reply:
            return {"id": ident, "status": "withheld"}
        # The portal limits strings in UTF-16 code units, not Python code points.
        short = reply.encode("utf-16-le")[:32000].decode("utf-16-le", errors="ignore")
        status = "partial" if reason == "length" or short != reply else "answered"
        return {"id": ident, "status": status, "text": short}
    except (*FAILURES, KeyError, IndexError, TypeError) as error:
        logging.warning("Local chat result uncertain (%s); not retrying", type(error).__name__)
        return result


def main():
    config = configparser.ConfigParser(interpolation=None)
    with (CONFIG / "config.ini").open(encoding="utf-8") as f:
        config.read_file(f)
    cfg = config["collector"]
    endpoint = Endpoint(cfg["origin"], private_key("chat-token"), cfg.get("ca_file"))
    key = private_key("chat-api-key")
    if key == endpoint.token or not re.fullmatch("[0-9a-f]{64}", endpoint.token):
        raise ValueError("Use separate service keys")
    port = config.getint("chat", "port", fallback=8642)
    if not 1 <= port <= 65535:
        raise ValueError("Invalid local port")
    if sys.argv[1:] == ["--check"]:
        exchange(http.client.HTTPConnection("127.0.0.1", port, timeout=5), "/v1/models", key, None)
        if portal(endpoint, {"check": True}) != {"ok": True}:
            raise ValueError("Unexpected portal response")
        print("Chat API and portal available. No message sent or claimed.")
        return
    if sys.argv[1:]:
        raise ValueError("Expected --check or no arguments")
    report = None
    deadline = 0
    while True:
        try:
            if report is not None:
                if portal(endpoint, report) != {"ok": True}:
                    raise ValueError("Unexpected acknowledgement")
                report = None
            job = portal(endpoint, {"poll": True, "wait": True})
            if job:
                report = ask(job, port, key, endpoint.token)
                deadline = time.monotonic() + 45
                continue
            time.sleep(0.2)
        except FAILURES as error:
            logging.warning("Portal unavailable or reply invalid (%s)", type(error).__name__)
            if report is not None and time.monotonic() >= deadline:
                logging.warning("Result delivery unconfirmed; the instruction will not be repeated")
                report = None
            time.sleep(8)


if __name__ == "__main__":
    try:
        main()
    except (*FAILURES, configparser.Error, KeyError) as error:
        sys.exit(f"Check chat configuration and both endpoints ({type(error).__name__})")
