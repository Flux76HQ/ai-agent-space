import json
import os
import runpy
import shutil
import socket
import sqlite3
import ssl
import subprocess
import sys
import tempfile
import threading
import time
import unittest
from contextlib import closing
from http.server import BaseHTTPRequestHandler, HTTPServer
from pathlib import Path
from queue import Queue
from types import SimpleNamespace
from unittest.mock import patch

import yaml
from delivery import Endpoint, Outbox, delay, deliver
from metadata import iso, opaque, summary

from office import Office

ROOT = Path(__file__).resolve().parent
PLUGIN = ROOT / "ai-agent-space"
NOW = 1781128795  # 23:59:55 in Amsterdam, June 2026


class Fixtures(unittest.TestCase):
    def setUp(self):
        folder = tempfile.TemporaryDirectory()
        self.addCleanup(folder.cleanup)
        self.path = Path(folder.name)
        self.home = self.path / ".hermes"
        self.home.mkdir()
        (self.home / "profile.yaml").write_text("display_name: Henk\n", encoding="utf8")
        self.board = self.home / "kanban.db"
        self.office = Office(self.home, self.board, {}, {"default": "Coordinator"})
        self.agent = opaque("default")

    def outbox(self, limit=10000):
        q = Outbox(self.path / "outbox.sqlite", "office", limit)
        self.addCleanup(q.db.close)
        return q

    def observe(self, kind, when=NOW, **extra):
        packet = {
            "kind": kind,
            "at": when,
            "profile": self.agent,
            "session": opaque("s"),
            "turn": opaque("t"),
            **extra,
        }
        return self.office.observe(packet, when)

    def test_metadata_is_read_only_and_does_not_export_credentials(self):
        (self.home / ".env").write_text("APP_SECRET=should-never-appear")
        (self.home / "profiles/logs").mkdir(parents=True)
        with closing(sqlite3.connect(self.home / "state.db")) as db:
            db.executescript("""
              CREATE TABLE sessions(id, started_at, title, model, input_tokens, output_tokens, system_prompt);
              INSERT INTO sessions VALUES('private-id', 123, 'Bearer abc123', 'test-model', 12, 5, 'full prompt');
              CREATE TABLE messages(content);
              INSERT INTO messages VALUES('confidential tool output');
            """)
        original = (self.home / "state.db").read_bytes()
        (self.home / "cron").mkdir()
        (self.home / "cron/jobs.json").write_text(
            json.dumps(
                {
                    "jobs": [
                        {
                            "name": "Morning report",
                            "prompt": "do not export this",
                            "next_run_at": "2026-06-10T10:35:00+02:00",
                            "last_status": "delivery_failed",
                            "last_error": "sensitive result",
                        },
                        {
                            "name": "my personal prompt...",
                            "prompt": "my personal prompt goes here",
                            "next_run_at": iso(NOW),
                        },
                    ]
                }
            )
        )
        events = self.office.scan(NOW)
        self.assertEqual(len(self.office.people), 1)
        profile = events[0][2]
        self.assertEqual(profile["name"], "Henk")
        self.assertEqual(profile["tokens"], 17)
        self.assertEqual(profile["model"], "test-model")
        self.assertEqual(profile["jobs"][0]["result"], "error")
        self.assertEqual(profile["jobs"][0]["next"], "2026-06-10T08:35:00.000Z")
        self.assertEqual(profile["jobs"][1]["name"], "@space:job")
        self.assertEqual(profile["state"]["kind"], "unknown")
        self.assertEqual(original, (self.home / "state.db").read_bytes())
        q = self.outbox()
        q.enqueue(events)
        stored = q.batch()[1].decode()
        for forbidden in (
            "should-never",
            "abc123",
            "private-id",
            "prompt",
            "sensitive",
            "confidential",
            "do not export",
        ):
            self.assertNotIn(forbidden, stored)
        profile = self.home / "profiles" / "new-one"
        profile.mkdir()
        (profile / "config.yaml").touch()
        self.office.scan(NOW + 15)
        self.assertIn(opaque("new-one"), self.office.people)
        self.assertFalse((profile / "state.db").exists())

    def test_sensitive_titles_are_discarded_as_a_whole(self):
        for text in (
            "TOKEN=abc",
            "export HOME=/var/user",
            "HTTP_PROXY",
            "${secret}",
            "Authorization: Bearer abc",
            "https://person:pass@host",
            "apiKey: abc",
            "ghp_abc",
            "sk-abc",
            "abc\npassword",
            "DATABASE_URL",
            "-----BEGIN PRIVATE KEY-----",
            "A" * 28,
            "x\u202ey",
            "<img src=bad>",
        ):
            with self.subTest(text=text):
                self.assertIsNone(summary(text))
        self.assertEqual(summary("Fix search results"), "Fix search results")

    def test_parallel_wait_tool_visitor_failure_and_freshness(self):
        self.office.scan(NOW)
        self.assertEqual(self.observe("thinking")[0][2]["state"]["kind"], "thinking")
        self.assertEqual(self.observe("attempt_failed")[0][2]["state"]["kind"], "unknown")
        self.observe("tool", tool="browser", id=opaque("browser"))
        self.observe("tool", tool="files", id=opaque("files"))
        self.observe("returned", id=opaque("files"))
        self.observe("join", id=opaque("child"))
        self.assertEqual(self.observe("end", session=opaque("child"), completed=True), [])
        result = self.observe("ask", id=opaque("question"), reason="approval", prompt="secret")
        self.assertEqual(result[0][2]["state"]["kind"], "waiting")
        self.assertEqual(result[1][2]["waiting"], 1)
        self.assertNotIn("secret", str(result))
        self.assertEqual(len(result[0][2]["visitors"]), 1)
        self.observe("leave", id=opaque("child"))
        self.observe("answer", id=opaque("question"))
        data = self.office.snapshot(self.agent, NOW + 1)[2]
        self.assertEqual(data["state"], {"kind": "tool", "tool": "browser"})
        self.assertEqual(data["visitors"], [])
        self.assertEqual(self.observe("end", error="timeout")[0][2]["state"]["kind"], "error")
        self.assertEqual(self.observe("end", NOW + 1, completed=True)[0][2]["state"]["kind"], "idle")
        self.observe("thinking", NOW + 2)
        expired = self.office.scan(NOW + 63)[0]
        self.assertEqual(expired[1], NOW + 2)
        self.assertNotEqual(expired[2]["state"]["kind"], "offline")
        self.assertEqual(
            self.observe("end", NOW + 64, completed=False)[0][2]["state"]["kind"], "unknown"
        )

    def test_kanban_routes_only_human_waits_and_counts_distinct_terminal_failures(self):
        second = self.home / "profiles/reviewer"
        second.mkdir(parents=True)
        (second / "config.yaml").touch()
        with closing(sqlite3.connect(self.board)) as db:
            db.executescript("""
                CREATE TABLE tasks(id, title, assignee, priority, status, block_kind, started_at, last_heartbeat_at, created_at);
                CREATE TABLE task_events(id INTEGER PRIMARY KEY, task_id, kind, created_at);
            """)
            db.executemany(
                "INSERT INTO tasks VALUES(?,?,?,?,?,?,?,?,?)",
                [
                    ("one", "Review report", "default", 5, "blocked", "needs_input", NOW, None, NOW),
                    ("two", "TOKEN=secret", "reviewer", 3, "todo", "dependency", NOW, None, NOW),
                ],
            )
            db.executemany(
                "INSERT INTO task_events(task_id,kind,created_at) VALUES(?,?,?)",
                [
                    ("one", "blocked", NOW),
                    ("two", "dependency_wait", NOW),
                    ("old", "completed", NOW - 86400),
                    ("three", "completed", NOW),
                    ("four", "gave_up", NOW),
                    ("four", "gave_up", NOW),
                    ("five", "crashed", NOW),
                ],
            )
            db.commit()
            snapshots = self.office.scan(NOW)
            self.assertNotIn("secret", str(snapshots))
            day = snapshots[-1][2]
            self.assertEqual((day["done"], day["failed"], day["waiting"]), (1, 1, 1))
            self.assertEqual(self.office.snapshot(self.agent, NOW)[2]["state"]["kind"], "waiting")
            db.execute(
                "UPDATE tasks SET assignee='reviewer',status='running',last_heartbeat_at=? WHERE id='one'",
                (NOW + 1,),
            )
            db.execute(
                "INSERT INTO task_events(task_id,kind,created_at) VALUES('one','assigned',?)", (NOW + 1,)
            )
            db.commit()
            self.office.scan(NOW + 2)
            self.assertEqual(self.office.snapshot(self.agent, NOW + 2)[2]["state"]["kind"], "handoff")
            self.assertEqual(
                self.office.snapshot(opaque("reviewer"), NOW + 2)[2]["task"], "Review report"
            )
            after = self.office.scan(NOW + 65)
            self.assertEqual(after[-1][2]["done"], 0)
            self.assertIsNone(after[-1][2]["running"])
            self.assertEqual(self.office.snapshot(opaque("reviewer"), NOW + 65)[1], NOW + 1)

    def test_outbox_survives_restart_and_preserves_retries_and_sequence(self):
        outbox = self.outbox()
        outbox.enqueue(self.office.scan(NOW))
        through, payload = outbox.batch()
        heartbeat = json.loads(outbox.heartbeat(False))[0]
        self.assertFalse(heartbeat["data"]["observing"])
        self.assertGreater(heartbeat["sequence"], through)
        outbox.db.close()
        restarted = self.outbox()
        self.assertEqual(restarted.batch(), (through, payload))
        restarted.enqueue(self.observe("thinking"))
        restarted.acknowledge(through)
        self.assertGreater(restarted.batch()[0], heartbeat["sequence"])
        self.assertEqual(len(json.loads(restarted.batch()[1])), 1)
        self.assertTrue(1 <= delay(1) < delay(2) < delay(3) < 60)
        self.assertEqual(delay(1000), 60)

    def test_limit_discards_oldest_and_ack_never_drops_newer_events(self):
        q = self.outbox(900)
        stored = self.office.scan(NOW)
        q.enqueue(stored)
        first, _ = q.batch()
        with self.assertLogs(level="WARNING"):
            q.enqueue(stored * 10)
        self.assertLessEqual(q.size, 900)
        q.acknowledge(first)
        sequence = [e["sequence"] for e in json.loads(q.batch()[1])]
        self.assertTrue(sequence and sequence[0] > first)
        self.assertEqual(sequence, sorted(sequence))

    def test_real_typescript_schema_accepts_emitted_events(self):
        if not shutil.which("node"):
            self.skipTest("Node is not installed")
        q = self.outbox()
        q.enqueue(self.office.scan(NOW) + self.observe("ask", id=opaque("ask"), reason="sudo"))
        payload = json.loads(q.batch()[1]) + json.loads(q.heartbeat(True))
        subprocess.run(
            [
                "node",
                "--input-type=module",
                "-e",
                (
                    "import {eventSchema} from './src/events.ts'; import {readFileSync} from 'node:fs';"
                    "for(const e of JSON.parse(readFileSync(0,'utf8')))eventSchema.parse(e)"
                ),
            ],
            input=json.dumps(payload),
            text=True,
            cwd=ROOT.parent,
            check=True,
        )

    @unittest.skipUnless(sys.platform == "linux", "requires Unix datagrams")
    def test_plugin_nonblocking_and_private(self):
        events = {}

        class Plugin:
            def on(self, target):
                def register(callback):
                    events[target] = callback
                    return callback

                return register

        sdk = SimpleNamespace(
            Plugin=Plugin,
            model=SimpleNamespace(
                request=SimpleNamespace(
                    started="pre_api_request", finished="post_api_request", failed="api_request_error"
                )
            ),
            input=SimpleNamespace(
                requested="on_human_input_request", resolved="on_human_input_resolved"
            ),
            tool=SimpleNamespace(started="on_tool_start", finished="post_tool_call"),
            subagent=SimpleNamespace(started="subagent_start", stopped="subagent_stop"),
            turn=SimpleNamespace(end="on_session_end"),
        )
        with (
            patch.dict(sys.modules, {"hermes_sdk": sdk}),
            patch.object(Path, "home", return_value=self.path),
        ):
            module = runpy.run_path(str(PLUGIN / "__init__.py"))
        self.assertEqual(
            sorted(events), yaml.safe_load((PLUGIN / "plugin.yaml").read_text())["provides_hooks"]
        )
        ctx = SimpleNamespace(services=SimpleNamespace(profile="default"))
        event = SimpleNamespace(
            tool_name="terminal",
            tool_call_id="private",
            args={"command": "private"},
            session_id="private",
            turn_id="private",
            result="private",
            prompt="private",
        )
        emit = events["on_tool_start"]
        self.assertIsNone(emit(ctx, event))
        path = Path(module["SOCKET"])
        path.parent.mkdir(parents=True)
        with socket.socket(socket.AF_UNIX, socket.SOCK_DGRAM) as sock:
            sock.bind(str(path))
            sock.settimeout(1)
            emit(ctx, event)
            body = sock.recv(2048)
            self.assertNotIn(b"private", body)
            self.assertEqual(json.loads(body)["profile"], self.agent)
            self.assertEqual(json.loads(body)["tool"], "terminal")
            for _ in range(50):
                self.assertIsNone(emit(ctx, event))

    @unittest.skipUnless(shutil.which("openssl"), "requires openssl")
    def test_https_verification_no_redirect_and_replay(self):
        cert, key = self.path / "cert.pem", self.path / "key.pem"
        subprocess.run(
            [
                "openssl",
                "req",
                "-x509",
                "-newkey",
                "rsa:2048",
                "-nodes",
                "-days",
                "1",
                "-subj",
                "/CN=localhost",
                "-addext",
                "subjectAltName=DNS:localhost",
                "-keyout",
                str(key),
                "-out",
                str(cert),
            ],
            check=True,
            stderr=subprocess.DEVNULL,
        )
        token = os.urandom(32).hex()
        calls = []

        class Receiver(BaseHTTPRequestHandler):
            def log_message(self, *args):
                pass

            def do_POST(self):
                calls.append(
                    (
                        self.path,
                        self.headers["Authorization"],
                        self.rfile.read(int(self.headers["Content-Length"])),
                    )
                )
                self.send_response(302 if len(calls) == 1 else 204)
                self.send_header("Location", "/not-allowed")
                self.end_headers()

        with HTTPServer(("127.0.0.1", 0), Receiver) as server:
            context = ssl.SSLContext(ssl.PROTOCOL_TLS_SERVER)
            context.load_cert_chain(cert, key)
            server.socket = context.wrap_socket(server.socket, server_side=True)
            thread = threading.Thread(target=server.serve_forever, daemon=True)
            thread.start()
            try:
                origin = f"https://localhost:{server.server_port}"
                with self.assertRaises(ValueError):
                    Endpoint("http://localhost", token)
                with self.assertLogs(level="WARNING") as logs:
                    self.assertFalse(deliver(Endpoint(origin, token), b"[]"))
                    self.assertFalse(
                        deliver(Endpoint(origin.replace("localhost", "127.0.0.1"), token, cert), b"[]")
                    )
                    endpoint = Endpoint(origin, token, cert)
                    self.assertFalse(deliver(endpoint, b"[]"))
                self.assertEqual(len(calls), 1)
                self.assertTrue(deliver(endpoint, b"[]"))
                self.assertEqual(calls, [("/api/v1/events", "Bearer " + token, b"[]")] * 2)
                self.assertNotIn(token, str(logs.output))
            finally:
                server.shutdown()
                thread.join()

    @unittest.skipUnless(
        sys.platform == "linux" and shutil.which("openssl"), "requires Linux and OpenSSL"
    )
    def test_service_offline_queue_restart_and_delivery(self):
        cert, key = self.path / "ca.pem", self.path / "server.key"
        subprocess.run(
            [
                "openssl",
                "req",
                "-x509",
                "-newkey",
                "rsa:2048",
                "-nodes",
                "-days",
                "1",
                "-subj",
                "/CN=localhost",
                "-addext",
                "subjectAltName=DNS:localhost",
                "-keyout",
                str(key),
                "-out",
                str(cert),
            ],
            check=True,
            stderr=subprocess.DEVNULL,
        )
        batches = Queue()
        accepting = threading.Event()
        token = os.urandom(32).hex()

        class Receiver(BaseHTTPRequestHandler):
            def log_message(self, *args):
                pass

            def do_POST(self):
                data = json.loads(self.rfile.read(int(self.headers["Content-Length"])))
                if self.headers.get("Authorization") != "Bearer " + token:
                    self.send_response(401)
                else:
                    batches.put(data)
                    self.send_response(204 if accepting.is_set() or not data else 503)
                self.end_headers()

        def next_batch(kind):
            for _ in range(12):
                batch = batches.get(timeout=15)
                if batch and batch[0]["type"] == kind:
                    return batch
            self.fail(f"No {kind} batch")

        config = self.path / ".config/ai-agent-space"
        config.mkdir(parents=True)
        (config / "token").write_text(token)
        (config / "token").chmod(0o600)
        env = dict(os.environ, HOME=str(self.path))
        cmd = [sys.executable, "-B", str(ROOT / "collector.py")]
        with HTTPServer(("127.0.0.1", 0), Receiver) as server:
            context = ssl.SSLContext(ssl.PROTOCOL_TLS_SERVER)
            context.load_cert_chain(cert, key)
            server.socket = context.wrap_socket(server.socket, server_side=True)
            thread = threading.Thread(target=server.serve_forever, daemon=True)
            thread.start()
            (config / "config.ini").write_text(
                f"[collector]\norigin=https://localhost:{server.server_port}\nsource_id=office\nca_file={cert}\n"
            )
            try:
                subprocess.run(cmd + ["--check"], env=env, check=True, timeout=15)
                self.assertEqual(batches.get(timeout=5), [])
                service = subprocess.Popen(cmd, env=env)
                try:
                    before = next_batch("agent.snapshot")
                    self.assertEqual(before[0]["data"]["name"], "Henk")
                finally:
                    service.terminate()
                    service.wait(timeout=15)
                while not batches.empty():
                    batches.get_nowait()
                accepting.set()
                service = subprocess.Popen(cmd, env=env)
                try:
                    replay = next_batch("agent.snapshot")
                    self.assertEqual(replay[: len(before)], before)
                    sock = self.path / ".local/state/ai-agent-space/observer.sock"
                    with socket.socket(socket.AF_UNIX, socket.SOCK_DGRAM) as channel:
                        channel.sendto(
                            json.dumps(
                                {
                                    "profile": self.agent,
                                    "at": time.time(),
                                    "kind": "ask",
                                    "reason": "clarify",
                                    "id": opaque("q"),
                                    "prompt": "private",
                                }
                            ).encode(),
                            str(sock),
                        )
                    batch = next_batch("agent.snapshot")
                    self.assertEqual(batch[0]["data"]["state"]["kind"], "waiting")
                    self.assertNotIn("private", str(batch))
                finally:
                    service.terminate()
                    service.wait(timeout=15)
            finally:
                server.shutdown()
                thread.join()


if __name__ == "__main__":
    unittest.main()
