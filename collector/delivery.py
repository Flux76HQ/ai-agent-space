"""Durable, bounded delivery to a single verified HTTPS origin."""

import http.client
import json
import logging
import math
import random
import sqlite3
import ssl
import time
from urllib.parse import urlsplit

from metadata import iso

LIMIT = 10 * 1024 * 1024
logger = logging.getLogger("space.delivery")


class Endpoint:
    def __init__(self, origin, token, ca_file=None):
        url = urlsplit(origin)
        if (
            url.scheme != "https"
            or not url.hostname
            or url.username is not None
            or url.path not in ("", "/")
            or url.query
            or url.fragment
            or url.port == 0
        ):
            raise ValueError("Use an HTTPS origin with an optional port and no path")
        if len(token) < 32 or not token.isascii() or not token.isprintable() or " " in token:
            raise ValueError("Invalid collector token")
        self.host, self.port = url.hostname, url.port
        self.context = ssl.create_default_context(cafile=ca_file or None)
        self.context.minimum_version = ssl.TLSVersion.TLSv1_2
        self.token = token

    def post(self, payload):
        connection = http.client.HTTPSConnection(self.host, self.port, timeout=5, context=self.context)
        try:
            connection.request(
                "POST",
                "/api/v1/events",
                payload,
                {
                    "Content-Type": "application/json",
                    "Authorization": "Bearer " + self.token,
                },
            )
            # Never follow redirects or log response bodies, even on proxy errors.
            return connection.getresponse().status
        finally:
            connection.close()


class Outbox:
    def __init__(self, path, source, limit=LIMIT):
        self.source, self.limit = source, limit
        self.db = sqlite3.connect(path, timeout=2)
        self.db.executescript("""
            PRAGMA journal_mode=WAL;
            PRAGMA wal_autocheckpoint=128;
            PRAGMA journal_size_limit=1048576;
            CREATE TABLE IF NOT EXISTS counter(
                id INTEGER PRIMARY KEY CHECK(id=1), source TEXT, seq INTEGER, dropped INTEGER
            );
            CREATE TABLE IF NOT EXISTS queue(seq INTEGER PRIMARY KEY, payload BLOB NOT NULL);
        """)
        with self.db:
            self.db.execute("INSERT OR IGNORE INTO counter VALUES(1,?,0,0)", (source,))
            if self.db.execute("SELECT source FROM counter").fetchone()[0] != source:
                raise ValueError("Source changed: drain and move the previous spool first")
        self.size = self.db.execute("SELECT coalesce(sum(length(payload)),0) FROM queue").fetchone()[0]

    def encode(self, kind, at, data, agent):
        # Millisecond evidence and monotonic sequence are independent on replay.
        seq = self.db.execute(
            "UPDATE counter SET seq=max(seq+1,?) RETURNING seq", (time.time_ns() // 1000,)
        ).fetchone()[0]
        event = {
            "version": 1,
            "sourceId": self.source,
            "sequence": seq,
            "mode": "live",
            "observedAt": iso(at),
            "eventId": str(seq),
            "type": kind,
            "data": data,
        }
        if agent:
            event["agentId"] = agent
        return seq, json.dumps(event, separators=(",", ":"), allow_nan=False).encode()

    def enqueue(self, events):
        if not events:
            return
        with self.db:
            dropped = 0
            for event in events:
                seq, payload = self.encode(*event)
                self.db.execute("INSERT INTO queue VALUES(?,?)", (seq, payload))
                self.size += len(payload)
            while self.size > self.limit:
                seq, length = self.db.execute(
                    "SELECT seq,length(payload) FROM queue ORDER BY seq LIMIT 1"
                ).fetchone()
                self.db.execute("DELETE FROM queue WHERE seq=?", (seq,))
                self.size -= length
                dropped += 1
            if dropped:
                self.db.execute("UPDATE counter SET dropped=dropped+?", (dropped,))
                logger.warning(
                    "Spool full: dropped %d oldest observations; refreshing snapshots", dropped
                )

    def heartbeat(self, observing):
        with self.db:
            _, payload = self.encode("heartbeat", time.time(), {"observing": observing}, None)
        return b"[" + payload + b"]"

    def batch(self):
        items, size, through = [], 2, None
        for seq, payload in self.db.execute("SELECT seq,payload FROM queue ORDER BY seq LIMIT 100"):
            if size + len(payload) + 1 > 512 * 1024:
                break
            items.append(payload)
            size += len(payload) + 1
            through = seq
        return through, b"[" + b",".join(items) + b"]"

    def acknowledge(self, through):
        with self.db:
            deleted = self.db.execute(
                "DELETE FROM queue WHERE seq<=? RETURNING length(payload)", (through,)
            )
            self.size -= sum(row[0] for row in deleted)


def deliver(endpoint, payload):
    try:
        status = endpoint.post(payload)
    except (OSError, http.client.HTTPException) as error:
        logger.warning("HTTPS delivery failed (%s)", type(error).__name__)
        return False
    if status != 204:
        logger.warning("Ingest returned HTTP %d; check token, source, mode and proxy", status)
        return False
    return True


def delay(failures):
    return min(60, math.pow(2, min(failures - 1, 6)) * random.uniform(1, 1.25))
