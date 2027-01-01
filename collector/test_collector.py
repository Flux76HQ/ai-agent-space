import base64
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
from uuid import uuid4

import yaml
from chat_bridge import ask, prepare_turn
from delivery import Endpoint, Outbox, delay, deliver
from metadata import block_request, iso, opaque, summary, sessions, task_elapsed

from office import Office
from usage import clean_limits, counters, refresh_limits, usage_snapshot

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

    def group_chat(self):
        for profile in ("coder", "reviewer", "writer"):
            folder = self.home / "profiles" / profile
            folder.mkdir(parents=True)
            (folder / "config.yaml").touch()
        db = sqlite3.connect(self.home / "shared-state.db")
        self.addCleanup(db.close)
        db.executescript("""
            CREATE TABLE hosted_rooms (room_id, members_json, disbanded_at);
            CREATE TABLE hosted_room_driver_tasks (
                room_id, thread_id, source_event_seq, task_id, execution_generation,
                status, started_at, terminal_at, payload_json
            );
        """)
        members = [
            {"profile": "default", "member_id": "chair"},
            {"profile": "coder", "member_id": "dev", "target": {"kind": "local", "profile": "coder"}},
            {"profile": "reviewer", "member_id": "reviewer"},
            {"profile": "writer", "member_id": "guest", "target": {"kind": "peer", "profile": "writer"}},
        ]
        db.execute("INSERT INTO hosted_rooms VALUES('private-room', ?, NULL)", (json.dumps(members),))
        for index, member in enumerate(members):
            payload = {
                "target_profile": member["profile"],
                "target_member_id": member["member_id"],
                "prompt": "confidential group message",
            }
            db.execute(
                "INSERT INTO hosted_room_driver_tasks VALUES ('private-room','thread',8,?,2,?,?,NULL,?)",
                (f"task-{index}", "running" if index == 0 else "queued", NOW, json.dumps(payload)),
            )
        db.commit()
        return db

    def test_only_local_speakers_join_and_leave_when_the_same_discussion_finishes(self):
        db = self.group_chat()
        db.execute("UPDATE hosted_room_driver_tasks SET status='running' WHERE task_id='task-3'")
        db.execute(
            "UPDATE hosted_room_driver_tasks SET source_event_seq=7,status='settled',terminal_at=? WHERE task_id='task-2'",
            (NOW,),
        )
        db.commit()
        events = self.office.scan(NOW)
        self.assertEqual(self.office.meetings.active, {self.agent: NOW})
        self.assertEqual(self.office.snapshot(self.agent, NOW)[2]["state"], {"kind": "meeting"})
        self.assertNotIn("confidential", str(events))
        self.assertNotIn("private-room", str(events))
        db.execute(
            "UPDATE hosted_room_driver_tasks SET status='settled',terminal_at=? WHERE task_id='task-0'",
            (NOW + 2,),
        )
        db.execute(
            "UPDATE hosted_room_driver_tasks SET status='running',started_at=? WHERE task_id='task-1'",
            (NOW + 3,),
        )
        db.commit()
        self.office.refresh_meetings(NOW + 4)
        self.assertEqual(self.office.meetings.active, {self.agent: NOW + 2, opaque("coder"): NOW + 3})
        self.assertEqual(
            self.observe("ask", NOW + 5, id=opaque("q"), reason="approval")[0][2]["state"]["kind"],
            "waiting",
        )
        self.assertEqual(
            self.observe("answer", NOW + 6, id=opaque("q"))[0][2]["state"]["kind"], "meeting"
        )
        db.execute("UPDATE hosted_room_driver_tasks SET status='cancelled' WHERE task_id='task-1'")
        db.commit()
        ended = self.office.refresh_meetings(NOW + 7)
        self.assertEqual({e[3] for e in ended}, {self.agent, opaque("coder")})
        self.assertTrue(all(e[2]["state"]["kind"] != "meeting" for e in ended))

    def test_only_fresh_matching_room_pulses_extend_running_turns(self):
        db = self.group_chat()
        self.office.scan(NOW)
        ids = {"room": opaque("private-room"), "task": opaque("task-0"), "member": opaque("chair")}
        self.observe("room", NOW + 58, generation=1, **ids)
        self.office.refresh_meetings(NOW + 61)
        self.assertFalse(self.office.meetings.active)
        refreshed = self.observe("room", NOW + 62, generation=2, **ids)
        self.assertEqual(refreshed[0][1], NOW + 62)
        self.assertEqual(refreshed[0][2]["state"]["kind"], "meeting")
        self.assertEqual(self.observe("end", NOW + 64, error="timeout")[0][2]["state"]["kind"], "error")
        db.execute("UPDATE hosted_rooms SET disbanded_at=?", (NOW + 65,))
        db.commit()
        self.office.refresh_meetings(NOW + 66)
        self.assertFalse(self.office.meetings.active)

    def test_first_group_created_between_scans_and_profile_local_store(self):
        self.office.scan(NOW)
        self.assertFalse(self.office.meetings.paths)
        db = self.group_chat()
        db.close()
        path = self.home / "state.db"
        (self.home / "shared-state.db").rename(path)
        before = path.read_bytes()
        events = self.observe(
            "room",
            NOW + 1,
            generation=2,
            room=opaque("private-room"),
            member=opaque("chair"),
            task=opaque("task-0"),
        )
        self.assertEqual(events[0][2]["state"]["kind"], "meeting")
        self.assertEqual(path.read_bytes(), before)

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

    def test_all_session_usage_is_split_once_including_model_switches(self):
        path = self.home / "state.db"
        with closing(sqlite3.connect(path)) as db, db:
            db.executescript("""
              CREATE TABLE sessions(id PRIMARY KEY, started_at, model, input_tokens, output_tokens,
                                    billing_provider, billing_mode, system_prompt);
              CREATE TABLE session_model_usage(session_id, model, billing_provider, billing_mode,
                                               input_tokens, output_tokens, task);
              INSERT INTO session_model_usage VALUES
                ('mix','claude-sonnet-4','anthropic','unknown',10,5,''),
                ('mix','gpt-5','openai-codex','subscription_included',6,4,''),
                ('mix','gpt-5','openai','unknown',400,100,'title_generation');
            """)
            db.executemany("INSERT INTO sessions VALUES(?,?,?,?,?,?,?,?)", [
                ("mix", NOW-90, "gpt-5", 19, 9, "openai-codex", "subscription_included", "private"),
                ("recent", NOW-86400, "anthropic/claude-opus-4", 5, 0, "anthropic", None, "private"),
                ("month", NOW-10*86400, "gpt-5", 9, 1, "openai", None, "private"),
                ("old", NOW-31*86400, "other", 12, 2, None, None, "private"),
            ] + [(f"s{i}", NOW-i, "gpt-5", 1, 0, "openai", None, None) for i in range(10)])
        original = path.read_bytes()
        result = counters(path, NOW)
        self.assertEqual(result["today"], {"claude": 15, "gpt": 20, "other": 3, "gptIncluded": 10})
        self.assertEqual(result["week"]["claude"], 20)
        self.assertEqual(result["month"]["gpt"], 30)
        self.assertEqual(result["all"]["other"], 17)
        self.assertEqual(counters(path, NOW+10)["today"], {"claude": 0, "gpt": 0, "other": 0})
        self.assertEqual(original, path.read_bytes())

    def test_inconsistent_routes_and_unknown_models_do_not_inflate_subscription_totals(self):
        path = self.home / "state.db"
        with closing(sqlite3.connect(path)) as db:
            db.executescript("""
              CREATE TABLE sessions(id, started_at, model, input_tokens, output_tokens,
                                    billing_provider, billing_mode);
              CREATE TABLE session_model_usage(session_id, model, billing_provider, billing_mode,
                                               input_tokens, output_tokens, task);
              INSERT INTO sessions VALUES
                ('mix', 123, 'gpt-5', 6, 4, 'openai-codex', 'subscription_included'),
                ('unknown', 123, 'custom', 1, 2, 'openai-codex', 'subscription_included'),
                ('conflict', 123, 'claude-opus-4', 2, 3, 'openai-codex', 'subscription_included');
              INSERT INTO session_model_usage VALUES
                ('mix', 'gpt-5', 'openai-codex', 'subscription_included', 8, 2, '');
            """)
        self.assertEqual(counters(path, NOW)["all"], {"claude": 0, "gpt": 0, "other": 18})

    @unittest.skipUnless(sys.platform == "linux" and os.geteuid() != 0, "requires a Linux service user")
    def test_update_installs_quota_timer_without_enabling_it_or_replacing_config(self):
        config = self.path / ".config/ai-agent-space/config.ini"
        config.parent.mkdir(parents=True)
        config.write_text("existing")
        systemctl = self.path / "systemctl"
        systemctl.write_text('#!/bin/sh\necho "$@" >> "$HOME/calls"\n')
        systemctl.chmod(0o700)
        env = dict(os.environ, HOME=str(self.path), PATH=f"{self.path}:{os.environ['PATH']}",
                   PYTHONPATH=str(Path(yaml.__file__).parent.parent))
        subprocess.run(["bash", "setup.sh", "update"], cwd=ROOT, env=env, check=True)
        self.assertEqual(config.read_text(), "existing")
        self.assertEqual((self.path / "calls").read_text().splitlines(), [
            "--user daemon-reload", "--user try-restart ai-agent-space.service"
        ])
        for unit in ("ai-agent-space-usage.service", "ai-agent-space-usage.timer"):
            self.assertEqual((self.path / ".config/systemd/user" / unit).read_bytes(),
                             (ROOT / unit).read_bytes())
        self.assertEqual((self.path / ".local/lib/ai-agent-space/usage.py").read_bytes(),
                         (ROOT / "usage.py").read_bytes())

    def test_missing_or_invalid_usage_never_looks_like_zero(self):
        path = self.home / "state.db"
        with closing(sqlite3.connect(path)) as db:
            db.executescript("""
              CREATE TABLE sessions(id, started_at, model, input_tokens, output_tokens);
              INSERT INTO sessions VALUES('hidden', 123, 'claude-opus-4', -1, 0);
            """)
        profile = self.home / "profiles" / "empty"
        profile.mkdir(parents=True)
        (profile / "SOUL.md").touch()
        with self.assertLogs(level="WARNING"), patch("usage.CACHE", self.path / "absent"):
            data = usage_snapshot(self.home, NOW)[2]
        self.assertEqual(data["agents"], [{"agentId": self.agent}, {"agentId": opaque("empty")}])
        self.assertFalse((profile / "state.db").exists())

    def test_quota_cli_exports_only_reported_windows_and_no_account_data(self):
        raw = {
            "provider": "anthropic", "source": "oauth_usage_api", "fetched_at": iso(NOW),
            "plan": "private-plan", "details": ["private-detail"], "windows": [
                {"label": "Current session", "used_percent": 0.5, "resets_at": iso(NOW+60)},
                {"label": "Sonnet week", "used_percent": 42, "detail": "private-note"},
                {"label": "Current week", "used_percent": None},
                {"label": "private-window", "used_percent": 80},
            ],
        }
        path = self.path / "limits.json"
        with patch("usage.CACHE", path), patch("usage.time.time", return_value=NOW), \
                patch("usage.subprocess.run", side_effect=[
                    SimpleNamespace(stdout=json.dumps(raw)), subprocess.TimeoutExpired("hermes", 40)
                ]) as run, self.assertLogs(level="WARNING"):
            self.assertTrue(refresh_limits())
            self.assertEqual(run.call_count, 2)
            self.assertNotIn("private", path.read_text())
            self.assertEqual(path.stat().st_mode & 0o077, 0)
            result = usage_snapshot(self.home, NOW)[2]["limits"]
            self.assertEqual(result, {"claude": {"at": iso(NOW), "sonnet": {"used": 42},
                                                  "session": {"used": 0.5, "resetsAt": iso(NOW+60)}}})
            self.assertNotIn("session", usage_snapshot(self.home, NOW+61)[2]["limits"]["claude"])
            self.assertFalse(usage_snapshot(self.home, NOW+901)[2]["limits"])
        self.assertIsNone(clean_limits("anthropic", {**raw, "unavailable_reason": "private"}, NOW))
        codex = {**raw, "provider": "openai-codex", "source": "usage_api", "windows": [
            {"label": "Weekly", "used_percent": 0}, {"label": "Session", "used_percent": 101},
        ]}
        self.assertEqual(clean_limits("openai-codex", codex, NOW), {"at": iso(NOW), "week": {"used": 0}})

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

    def test_usage_is_the_latest_session_including_zero_and_safe_job_identity(self):
        path = self.home / "state.db"
        with closing(sqlite3.connect(path)) as db:
            db.executescript("""
                CREATE TABLE sessions(id, started_at, title, model, input_tokens, output_tokens);
            """)
            db.executemany("INSERT INTO sessions VALUES(?,?,?,?,?,?)", [
                ("old", NOW - 900, "Previous", "old-model", 10000, 20000),
                ("new", NOW - 30, "Current", "current-model", 0, 0),
            ])
            db.commit()
        usage = sessions(path)
        self.assertEqual(usage["tokens"], 0)
        self.assertEqual(usage["model"], "current-model")
        self.assertEqual(usage["usageSince"], iso(NOW - 30))
        (self.home / "cron").mkdir()
        (self.home / "cron/jobs.json").write_text(json.dumps({"jobs": [
            {"id": "local-private-id", "name": "Report", "next_run_at": iso(NOW + 3600)},
        ]}))
        before = path.read_bytes()
        data = self.office.scan(NOW)[0][2]
        self.assertEqual(data["jobs"][0]["id"], opaque("local-private-id"))
        self.assertNotIn("local-private-id", json.dumps(data))
        self.assertEqual(path.read_bytes(), before)

    def test_active_session_follows_observed_turn_not_newest_session(self):
        path = self.home / "state.db"
        with closing(sqlite3.connect(path)) as db:
            db.executescript("""
                CREATE TABLE sessions(id, started_at, title, model, input_tokens, output_tokens);
                INSERT INTO sessions VALUES('older-private-id', 100, 'Review', 'model-a', 42, 7);
                INSERT INTO sessions VALUES('newer-private-id', 200, 'Report', 'model-b', 0, 0);
            """)
        older, newer = opaque("older-private-id"), opaque("newer-private-id")
        self.assertNotIn("activeSessionId", self.office.scan(NOW)[0][2])
        tool = self.observe("tool", session=older, tool="files", id=opaque("call"))[0][2]
        self.assertEqual(tool["activeSessionId"], older)
        self.assertEqual(tool["model"], "model-b")
        self.assertEqual(tool["sessions"][1], {
            "id": older, "at": iso(100), "title": "Review", "model": "model-a", "tokens": 49,
        })
        self.assertNotIn("private-id", json.dumps(tool))
        wait = self.observe("ask", NOW + 1, session=newer, reason="clarify", id=opaque("q"))[0][2]
        self.assertEqual(wait["activeSessionId"], newer)
        self.assertEqual(self.observe("answer", NOW + 2, id=opaque("q"))[0][2]["activeSessionId"], older)
        ended = self.observe("end", NOW + 3, session=older, completed=True)[0][2]
        self.assertNotIn("activeSessionId", ended)
        self.observe("working", NOW + 4, session=newer)
        self.assertNotIn("activeSessionId", self.office.snapshot(self.agent, NOW + 65)[2])

    def test_task_time_totals_retries_and_freezes_unconfirmed_running_work(self):
        with closing(sqlite3.connect(":memory:")) as db:
            db.row_factory = sqlite3.Row
            db.execute("CREATE TABLE task_runs(id, task_id, started_at, ended_at, last_heartbeat_at)")
            tasks = [
                {"id": key, "status": status, "current_run_id": run,
                 "started_at": start, "last_heartbeat_at": heartbeat}
                for key, status, run, start, heartbeat in [
                    ("retry", "running", 3, NOW - 12000, NOW),
                    ("done", "done", None, NOW - 10000, None),
                    ("stale", "running", 5, NOW - 1000, NOW - 300),
                    ("new", "ready", None, None, None),
                    ("unknown", "done", None, NOW - 100, None),
                    ("invalid", "running", 7, NOW - 100, NOW),
                    ("unconfirmed", "running", 8, NOW - 30, None),
                ]
            ]
            db.executemany("INSERT INTO task_runs VALUES(?,?,?,?,?)", [
                (1, "retry", NOW - 12000, NOW - 8400, None),
                (2, "retry", NOW - 8000, NOW - 6200, None),
                (3, "retry", NOW - 600, None, NOW),
                (4, "done", NOW - 10000, NOW - 1000, None),
                (5, "stale", NOW - 1000, None, NOW - 300),
                (6, "invalid", NOW - 100, NOW - 200, None),
                (7, "invalid", NOW - 50, None, NOW),
                (8, "unconfirmed", NOW - 30, None, None),
            ])
            elapsed = task_elapsed(db, tasks, NOW)
            self.assertEqual(elapsed, {"retry": 6000, "done": 9000, "stale": 700, "new": 0, "unconfirmed": 0})
            later = task_elapsed(db, tasks, NOW + 120)
            self.assertEqual(later["retry"], 6000)
            self.assertEqual(later["stale"], 700)
            self.assertEqual(later["unconfirmed"], 0)
            db.execute("DROP TABLE task_runs")
            self.assertEqual(task_elapsed(db, tasks, NOW), {})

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

    def test_session_steps_follow_the_event_even_if_another_session_has_priority(self):
        self.office.scan(NOW)
        first, second = opaque("waiting-session"), opaque("working-session")
        wait = self.observe("ask", session=first, id=opaque("q"), reason="clarify",
                            prompt="never export")[0][2]
        self.assertEqual(wait["sessionStep"], {
            "sessionId": first, "at": iso(NOW), "kind": "ask", "code": "clarify",
        })
        response = self.observe("returned", NOW+1, session=second, tool="terminal",
                                command="git status", result="never export", error="tool")[0][2]
        self.assertEqual(response["activeSessionId"], first)
        self.assertEqual(response["sessionStep"], {
            "sessionId": second, "at": iso(NOW+1), "kind": "returned", "tool": "terminal",
            "outcome": "error",
        })
        ended = self.observe("end", NOW+2, session=second, error="timeout", output="private")[0][2]
        self.assertEqual(ended["sessionStep"], {
            "sessionId": second, "at": iso(NOW+2), "kind": "end", "outcome": "error", "code": "timeout",
        })
        self.assertNotIn("sessionStep", self.office.scan(NOW+3)[0][2])
        self.assertNotIn("sessionStep", self.observe("working", NOW+4, session="")[0][2])

    def test_possible_questions_survive_completion_but_not_a_new_turn_in_that_session(self):
        self.office.scan(NOW)
        self.observe("question", assistant_response="must stay private?")
        completed = self.observe("end", NOW + 1, completed=True)[0][2]
        self.assertEqual(completed["state"]["kind"], "idle")
        self.assertNotIn("private", str(completed))
        self.assertEqual(
            completed["notices"],
            [{"kind": "question", "since": iso(NOW), "label": "@space:discord-question"}],
        )
        self.assertEqual(self.office.day(NOW + 1)[2]["waiting"], 0)
        other = self.observe("thinking", NOW + 2, session=opaque("other"), turn=opaque("new"))
        self.assertEqual(other[0][2]["notices"], completed["notices"])
        self.assertNotIn("notices", self.observe("thinking", NOW + 3, turn=opaque("next"))[0][2])
        self.observe("question", NOW + 4)
        self.assertNotIn("notices", self.office.snapshot(self.agent, NOW + 86405)[2])

    def test_old_unresolved_prompt_is_only_a_reminder_until_resolution(self):
        self.office.scan(NOW)
        ref = opaque("pending")
        self.observe("ask", id=ref, reason="clarify")
        expired = self.office.snapshot(self.agent, NOW + 61)
        self.assertEqual(expired[1], NOW)
        self.assertNotEqual(expired[2]["state"]["kind"], "waiting")
        self.assertEqual(expired[2]["notices"][0]["label"], "@space:clarify")
        self.assertNotIn("notices", self.observe("answer", NOW + 62, id=ref)[0][2])

    def test_private_or_malformed_block_reasons_never_become_a_question(self):
        for reason in ("TOKEN=abc", "Wachtwoord: abc?", "Read /etc/hosts?", "ghp_abc", "A\nB", "x " * 100, 42):
            self.assertIsNone(block_request(json.dumps({"kind": "needs_input", "reason": reason})))
        self.assertIsNone(block_request('{"kind":"dependency","reason":"another card"}'))
        self.assertIsNone(block_request("bad json"))

    def test_chat_targets_only_the_default_local_agent_and_returns_only_the_final_answer(self):
        job = {"id": str(uuid4()), "thread": str(uuid4()), "text": "What is next?"}
        key, token = os.urandom(32).hex(), os.urandom(32).hex()
        calls = []

        class LocalAgent(BaseHTTPRequestHandler):
            def log_message(self, *args):
                pass

            def do_POST(self):
                calls.append((self.path, self.headers, json.loads(self.rfile.read(int(self.headers["Content-Length"])))))
                self.send_response(200)
                self.end_headers()
                self.wfile.write(json.dumps({
                    "choices": [{"finish_reason": "stop", "message": {
                        "role": "assistant", "content": "The review.", "reasoning_content": "private",
                    }}],
                    "tool_output": "private",
                }).encode())

        with HTTPServer(("127.0.0.1", 0), LocalAgent) as server:
            thread = threading.Thread(target=server.handle_request, daemon=True)
            thread.start()
            result = ask(job, server.server_port, key, token)
            thread.join(3)
        self.assertEqual(result, {"id": job["id"], "status": "answered", "text": "The review."})
        path, headers, body = calls[0]
        self.assertEqual(path, "/v1/chat/completions")
        self.assertEqual(headers["Authorization"], "Bearer " + key)
        self.assertEqual(headers["X-Hermes-Session-Id"], "space-" + job["thread"])
        self.assertEqual(headers["Idempotency-Key"], job["id"])
        self.assertEqual(body, {"model": "hermes-agent", "stream": False,
                                "messages": [{"role": "user", "content": job["text"]}]})
        with patch("chat_bridge.exchange", side_effect=TimeoutError) as attempt:
            self.assertEqual(ask(job, 8642, key, token)["status"], "unknown")
            attempt.assert_called_once()
        with patch("chat_bridge.exchange") as exchange:
            for reason, content, status in [
                ("length", "part", "partial"), ("cancelled", "diagnostic", "failed"),
                ("stop", "API_KEY=abc", "withheld"), ("stop", key, "withheld"),
            ]:
                exchange.return_value = {"choices": [{"finish_reason": reason,
                                          "message": {"role": "assistant", "content": content}}]}
                outcome = ask(job, 8642, key, token)
                self.assertEqual(outcome["status"], status)
                self.assertEqual("text" in outcome, status == "partial")

    def test_chat_filters_complete_assignments_before_reporting_and_keeps_safe_lines(self):
        job = {"id": str(uuid4()), "thread": str(uuid4()), "text": "Status?"}
        with patch("chat_bridge.exchange") as exchange:
            def answer(content, reason="stop"):
                exchange.return_value = {"choices": [{"finish_reason": reason, "message": {
                    "role": "assistant", "content": content,
                }}]}
                return ask(job, 8642, "local-key", "bridge-token")

            text = ("Klaar.\r\nAPI_KEY=fixture-one\r\nAuthorization: Bearer fixture-two\r\n"
                    "Wachtwoord: 'fixture-three'\nLees agent-wiki/home.md.")
            self.assertEqual(answer(text), {
                "id": job["id"], "status": "partial",
                "text": "Klaar.\n@space:redacted\n@space:redacted\n@space:redacted\nLees agent-wiki/home.md.",
            })
            self.assertEqual(answer(text, "length"), {"id": job["id"], "status": "withheld"})
            for unsafe in (
                "Klaar.\nAPI_KEY=local-key", "Klaar.\nTOKEN=bridge-token",
                "Klaar.\nAPI_KEY=fixture-one\nHerhaling: fixture-one",
                "Klaar.\nWachtwoord:\nfixture-two", "Klaar.\nAuthorization: Bearer\nfixture-three",
                "Klaar.\nAPI_KEY=first\n  continued", "Klaar.\nsecret: |\n  continued",
                "Klaar.\n-----BEGIN PRIVATE KEY-----\nbody\n-----END PRIVATE KEY-----",
                "Klaar.\n```sh\nexport EXAMPLE=fixture\n```",
                "Klaar.\nTOKEN=fixture\npassword: 'unclosed\nmore",
                "Klaar.\nAPI_KEY=fixture\nhttps://user:example@example.org",
                "TOKEN=one\nTOKEN=two", "Klaar.\nAPI_KEY=fixture\n" + "a" * 16000,
            ):
                with self.subTest(example=unsafe[:28]):
                    self.assertEqual(answer(unsafe), {"id": job["id"], "status": "withheld"})
            plain = "Geen wijzigingen. Zie https://example.org/readme en agent-wiki/home.md."
            self.assertEqual(answer(plain), {"id": job["id"], "status": "answered", "text": plain})

    def test_chat_prepares_images_and_private_documents_without_using_user_paths(self):
        image = (ROOT.parent / "public/icon-192.png").read_bytes()
        with tempfile.TemporaryDirectory() as folder:
            root = Path(folder)
            content = prepare_turn(root, "Review", [
                {"name": "voorbeeld.png", "data": base64.b64encode(image).decode()},
                {"name": "notes.md", "data": "YWJj"},
            ])
            self.assertTrue(content[1]["image_url"]["url"].startswith("data:image/png;base64,"))
            self.assertEqual((root / "in" / "1.png").read_bytes(), image)
            self.assertEqual((root / "in" / "2.md").read_bytes(), b"abc")
            self.assertFalse((root / "in" / "notes.md").exists())
        self.assertFalse(root.exists())

    @unittest.skipUnless(sys.platform == "linux", "requires Linux file descriptor checks")
    def test_chat_returns_only_explicit_per_turn_files_and_inline_images(self):
        job = {"id": str(uuid4()), "thread": str(uuid4()), "text": "Please share a report"}
        marker = base64.b64encode((ROOT.parent / "public/icon-192.png").read_bytes()).decode()
        with patch("chat_bridge.exchange") as exchange:
            def turn(*_):
                (self.path / "out" / "report.txt").write_text("Report")
                return {"choices": [{"finish_reason": "stop", "message": {
                    "role": "assistant", "content": f"![image](data:image/png;base64,{marker})",
                }}]}
            exchange.side_effect = turn
            result = ask(job, 8642, "local-key", "remote-key", self.path)
            self.assertEqual(result["text"], "")
            self.assertEqual(result["files"][0]["data"], marker)
            self.assertEqual(base64.b64decode(result["files"][1]["data"]), b"Report")
            with tempfile.TemporaryDirectory() as folder:
                root = Path(folder)
                def mixed(*_):
                    (root / "out" / "report.txt").write_text("Report")
                    return {"choices": [{"finish_reason": "stop", "message": {
                        "role": "assistant", "content": "Report ready.\nAPI_KEY=example",
                    }}]}
                exchange.side_effect = mixed
                self.assertEqual(ask(job, 8642, "local-key", "remote-key", root),
                                 {"id": job["id"], "status": "withheld"})
            with tempfile.TemporaryDirectory() as folder:
                root = Path(folder)
                def link(*_):
                    (root / "out" / "secret.txt").symlink_to(self.path / "out" / "report.txt")
                    return {"choices": [{"finish_reason": "stop", "message": {
                        "role": "assistant", "content": "Ready",
                    }}]}
                exchange.side_effect = link
                self.assertEqual(ask(job, 8642, "local-key", "remote-key", root)["status"], "withheld")

    def test_kanban_routes_only_human_waits_and_counts_distinct_terminal_failures(self):
        second = self.home / "profiles/reviewer"
        second.mkdir(parents=True)
        (second / "config.yaml").touch()
        with closing(sqlite3.connect(self.board)) as db:
            db.executescript("""
                CREATE TABLE tasks(id, title, assignee, priority, status, block_kind, started_at, last_heartbeat_at, created_at, current_run_id);
                CREATE TABLE task_events(id INTEGER PRIMARY KEY, task_id, kind, created_at, payload, run_id);
            """)
            db.executemany(
                "INSERT INTO tasks VALUES(?,?,?,?,?,?,?,?,?,NULL)",
                [
                    ("one", "Review report", "default", 5, "blocked", "needs_input", NOW, None, NOW),
                    ("two", "TOKEN=secret", "reviewer", 3, "todo", "dependency", NOW, None, NOW),
                ],
            )
            db.executemany(
                "INSERT INTO task_events(task_id,kind,created_at) VALUES(?,?,?)",
                [
                    ("one", "blocked", NOW - 7200),
                    ("one", "assigned", NOW - 5),
                    ("two", "dependency_wait", NOW),
                    ("old", "completed", NOW - 86400),
                    ("three", "completed", NOW),
                    ("four", "gave_up", NOW),
                    ("four", "gave_up", NOW),
                    ("five", "crashed", NOW),
                ],
            )
            db.execute("UPDATE task_events SET payload=? WHERE kind='blocked'", (
                json.dumps({"kind": "needs_input", "reason": "Publish the review?", "other": "secret"}),
            ))
            db.commit()
            snapshots = self.office.scan(NOW)
            self.assertNotIn("secret", str(snapshots))
            day = snapshots[-1][2]
            self.assertEqual((day["done"], day["failed"], day["waiting"]), (1, 1, 1))
            self.assertEqual(self.office.snapshot(self.agent, NOW)[2]["state"]["kind"], "unknown")
            self.observe("tool", NOW + 89, tool="browser", id=opaque("browser"))
            refreshed = self.office.scan(NOW + 90)
            waiting = next(e for e in refreshed if "input" in e[2])
            self.assertEqual(waiting[1], NOW + 90)
            self.assertEqual(waiting[2]["input"], {"since": iso(NOW - 7200), "request": "Publish the review?"})
            active = self.office.snapshot(self.agent, NOW + 91)[2]
            self.assertEqual(active["state"], {"kind": "tool", "tool": "browser"})
            self.assertNotIn("task", active)
            self.assertEqual(self.office.day(NOW + 91)[2]["waiting"], 1)
            self.observe("end", NOW + 91, completed=True)
            db.execute(
                "UPDATE tasks SET assignee='reviewer',status='running',last_heartbeat_at=? WHERE id='one'",
                (NOW + 91,),
            )
            db.execute(
                "INSERT INTO task_events(task_id,kind,created_at) VALUES('one','assigned',?)",
                (NOW + 91,),
            )
            db.commit()
            resumed = self.office.scan(NOW + 92)
            self.assertFalse(any("input" in e[2] for e in resumed))
            self.assertEqual(self.office.snapshot(self.agent, NOW + 92)[2]["state"]["kind"], "handoff")
            self.assertEqual(
                self.office.snapshot(opaque("reviewer"), NOW + 92)[2]["task"], "Review report"
            )
            after = self.office.scan(NOW + 155)
            self.assertEqual(after[-1][2]["done"], 0)
            self.assertIsNone(after[-1][2]["running"])
            self.assertEqual(self.office.snapshot(opaque("reviewer"), NOW + 155)[1], NOW + 91)

    def test_task_steps_match_board_run_and_owner_without_reading_output(self):
        with closing(sqlite3.connect(self.board)) as db:
            db.executescript("""
                CREATE TABLE tasks(id, title, assignee, priority, status, block_kind, started_at,
                                   last_heartbeat_at, created_at, current_run_id);
                CREATE TABLE task_events(id INTEGER PRIMARY KEY, task_id, kind, created_at, payload, run_id);
            """)
            for task in ("first", "other"):
                db.execute("INSERT INTO tasks VALUES(?,?, 'default',1,'running',NULL,?,?,?,9)",
                           (task, task, NOW, NOW, NOW))
            for kind, data in [
                ("heartbeat", {"note": "Checking search results", "output": "private"}),
                ("heartbeat", {"note": "TOKEN=private"}),
                ("commented", {"body": "private"}),
            ]:
                db.execute("INSERT INTO task_events(task_id,kind,created_at,payload,run_id) VALUES('first',?,?,?,9)",
                           (kind, NOW - 1, json.dumps(data)))
            db.commit()
            before = self.office.scan(NOW)
            self.assertNotIn("private", str(before))
            for wrong in (f"{self.board}\nfirst\n8", "other-board\nfirst\n9"):
                unmatched = self.observe("thinking", work=opaque(wrong))
                self.assertEqual(len(unmatched), 1)
                self.assertNotIn("task", unmatched[0][2])
            link = opaque(f"{self.board}\nfirst\n9")
            self.observe("thinking", work=link)
            output = self.observe("returned", NOW + 1, work=link, tool="terminal", command="git diff …",
                                  outcome="ok", ms=123, result="private")
            self.assertEqual(output[-1][2]["id"], opaque("first"))
            self.assertEqual(output[0][2]["sessionStep"], {
                "sessionId": opaque("s"), "task": "first", "at": iso(NOW+1), "kind": "returned",
                "tool": "terminal", "command": "git diff …", "ms": 123, "outcome": "ok",
            })
            steps = output[-1][2]["steps"]
            self.assertEqual(steps[0]["command"], "git diff …")
            self.assertEqual(steps[0]["ms"], 123)
            self.assertEqual(steps[1]["kind"], "thinking")
            self.assertEqual(steps[-1]["note"], "Checking search results")
            self.assertNotIn("private", str(output))
            tool = self.observe("tool", NOW + 2, work=link, tool="terminal",
                                command="npm test", args="private")[0][2]
            self.assertEqual(tool["task"], "first")
            self.assertEqual(tool["state"]["command"], "npm test")
            self.assertNotIn("private", str(tool))
            db.execute("UPDATE tasks SET current_run_id=10 WHERE id='first'")
            db.commit()
            after = self.office.scan(NOW + 15)
            self.assertNotIn("git diff", str(after))
            self.assertNotIn("command", self.office.snapshot(self.agent, NOW + 15)[2]["state"])
            self.assertEqual(len(self.observe("thinking", NOW + 16, work=link)), 1)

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
        self.group_chat()
        q = self.outbox()
        with closing(sqlite3.connect(self.home / "state.db")) as db:
            db.executescript("""
              CREATE TABLE sessions(id, started_at, title, model, input_tokens, output_tokens);
              INSERT INTO sessions VALUES('private-id', 123, 'Session', 'gpt-5', 12, 5);
            """)
        with patch("usage.CACHE", self.path / "absent"):
            usage = usage_snapshot(self.home, NOW)
        self.assertEqual(usage[2]["agents"][0]["periods"]["all"]["gpt"], 17)
        q.enqueue(
            self.office.scan(NOW)
            + [usage]
            + self.observe("question")
            + self.observe("ask", id=opaque("ask"), reason="sudo")
        )
        payload = json.loads(q.batch()[1]) + json.loads(q.heartbeat(True))
        self.assertTrue(any(e["data"].get("state", {}).get("kind") == "meeting" for e in payload))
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
            gateway=SimpleNamespace(room=SimpleNamespace(member_activity="on_room_member_activity")),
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
            turn=SimpleNamespace(end="on_session_end", reply_ready="post_llm_call"),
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
            event.args = {"command": "git diff -- private/path TOKEN=private"}
            with patch.dict(os.environ, {
                "HERMES_KANBAN_DB": str(self.board),
                "HERMES_KANBAN_TASK": "private-card",
                "HERMES_KANBAN_RUN_ID": "7",
            }):
                emit(ctx, event)
                payload = sock.recv(2048)
                self.assertNotIn(b"private", payload)
                self.assertEqual(json.loads(payload)["command"], "git diff …")
                self.assertEqual(json.loads(payload)["work"], opaque(f"{self.board}\nprivate-card\n7"))
                event.args = {"command": "unknown --secret private"}
                emit(ctx, event)
                self.assertNotIn("command", json.loads(sock.recv(2048)))
            reply = events["post_llm_call"]
            event.platform = "discord"
            event.assistant_response = "Private question?   \n"
            self.assertIsNone(reply(ctx, event))
            hint = sock.recv(2048)
            self.assertNotIn(b"private", hint.lower())
            self.assertEqual(json.loads(hint)["kind"], "question")
            event.platform = "cli"
            reply(ctx, event)
            event.platform = "discord"
            event.assistant_response = "Question? Already answered."
            reply(ctx, event)
            room_event = SimpleNamespace(
                room_id="private-room",
                member_id="private-member",
                task_id="private-task",
                execution_generation=2,
                kind="message.delta",
                payload_view={"text": "private transcript", "args": {"command": "private command"}},
            )
            with patch("time.monotonic", return_value=100):
                for _ in range(30):
                    events["on_room_member_activity"](ctx, room_event)
            packet = sock.recv(2048)
            self.assertNotIn(b"private", packet)
            self.assertEqual(
                json.loads(packet),
                {
                    "profile": self.agent,
                    "kind": "room",
                    "room": opaque("private-room"),
                    "task": opaque("private-task"),
                    "member": opaque("private-member"),
                    "generation": 2,
                    "at": json.loads(packet)["at"],
                },
            )
            sock.setblocking(False)
            with self.assertRaises(BlockingIOError):
                sock.recv(2048)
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
