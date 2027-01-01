"""Reduce local observations into the provider-independent v1 snapshots."""

import logging
import math
import re
import sqlite3
from collections import OrderedDict, deque
from datetime import datetime

from meetings import Meetings
from metadata import ZONE, board, iso, metadata, opaque, profiles, summary

logger = logging.getLogger("space.office")
NOTICE_TTL = 24 * 60 * 60
TURN_ERRORS = ("rate_limit", "billing", "timeout", "server_error", "overloaded", "failed")


def identifier(value):
    return isinstance(value, str) and re.fullmatch(r"[0-9a-f]{24}", value)


def terminal_command(event):
    command = summary(event.get("command"), limit=48)
    if command and re.fullmatch(r"[a-z0-9 -]+(?: …)?", command):
        return command
    return None


def observer_step(event, at):
    kind = event["kind"]
    step = {"kind": kind, "at": iso(at)}
    if kind in ("tool", "returned"):
        action = event.get("action") or event.get("tool")
        if action in ("terminal", "files", "browser", "github", "read_file", "write_file",
                      "patch", "search_files", "process_manage"):
            step["tool"] = action
        if action == "terminal" and (command := terminal_command(event)):
            step["command"] = command
        if event.get("outcome") in ("ok", "error", "cancelled", "blocked"):
            step["outcome"] = event["outcome"]
        if type(event.get("ms")) is int and 0 <= event["ms"] <= 86400000:
            step["ms"] = event["ms"]
    return step


class Activity:
    def __init__(self):
        self.turns = {}
        self.waits = {}
        self.questions = {}
        self.tools = {}
        self.children = {}
        self.last_error = None
        self.last = (0, {"kind": "unknown"})

    def observe(self, event, at):
        kind = event.get("kind")
        session = event.get("session", "")
        turn = event.get("turn", "")
        ref = event.get("id", "")
        if not all(isinstance(v, str) and (not v or identifier(v)) for v in (session, turn, ref)):
            return False
        if session in self.children and kind not in ("ask", "answer"):
            return False
        key = (session, turn)
        work = event.get("work") if identifier(event.get("work")) else None
        if kind == "question":
            if not session:
                return False
            self.questions[session] = (at, turn)
        elif kind in ("ask", "answer"):
            if not ref:
                return False
            if kind == "ask":
                reason = event.get("reason")
                if reason not in ("approval", "clarify", "sudo", "input"):
                    return False
                self.waits[ref] = (
                    at,
                    {
                        "kind": "waiting",
                        "request": "@space:" + reason,
                        "since": iso(at),
                        "urgency": 2 if reason != "clarify" else 1,
                    },
                    session, None,
                )
            else:
                self.waits.pop(ref, None)
        elif kind in ("join", "leave"):
            if not ref:
                return False
            if kind == "join":
                self.children[ref] = (at, key)
            else:
                self.children.pop(ref, None)
        elif kind == "tool":
            tool = event.get("tool")
            if tool in ("terminal", "files", "browser", "github"):
                state = {"kind": "tool", "tool": tool}
                if work and tool == "terminal" and (command := terminal_command(event)):
                    state["command"] = command
                self.tools[(key, ref)] = (at, state, session, work)
            self.turns[key] = (at, {"kind": "working"}, session, work)
        elif kind == "returned":
            self.tools.pop((key, ref), None)
            self.turns[key] = (at, {"kind": "working"}, session, work)
            if event.get("error") == "tool":
                self.last_error = "@space:tool"
        elif kind in ("thinking", "working"):
            if kind == "thinking" and session in self.questions:
                since, previous = self.questions[session]
                if at >= since and (not previous or turn != previous):
                    del self.questions[session]
            self.turns[key] = (at, {"kind": kind}, session, work)
        elif kind == "attempt_failed":
            self.turns.pop(key, None)
            self.last = (at, {"kind": "unknown"})
        elif kind == "end":
            self.turns.pop(key, None)
            self.tools = {k: v for k, v in self.tools.items() if k[0] != key}
            self.children = {k: v for k, v in self.children.items() if v[1] != key}
            code = event.get("error")
            if code in TURN_ERRORS:
                self.last_error = "@space:" + code
                self.last = (at, {"kind": "error", "reason": self.last_error})
            else:
                self.last = (at, {"kind": "idle" if event.get("completed") is True else "unknown"})
        else:
            return False
        return True

    def state(self, now):
        expired = []
        for table in (self.turns, self.tools, self.children):
            for key, (at, *_) in list(table.items()):
                if now - at > 60:
                    expired.append(at)
                    del table[key]
        if expired and max(expired) > self.last[0]:
            self.last = (max(expired), {"kind": "unknown"})
        active = []
        for ref, wait in list(self.waits.items()):
            at = wait[0]
            if now - at <= 60:
                active.append(wait)
            elif now - at > NOTICE_TTL:
                del self.waits[ref]
            elif at > self.last[0]:
                self.last = (at, {"kind": "unknown"})
        if active:
            return max(active, key=lambda pair: (pair[1]["urgency"], -pair[0]))
        for table in (self.tools, self.turns):
            if table:
                return max(table.values(), key=lambda pair: pair[0])
        return (*self.last, None, None)

    def notices(self, now):
        # Notices never include session, request or message identifiers.
        self.questions = {
            key: item for key, item in self.questions.items() if now - item[0] <= NOTICE_TTL
        }
        notices = []
        if self.questions:
            at = max(item[0] for item in self.questions.values())
            notices.append({"kind": "question", "since": iso(at), "label": "@space:discord-question"})
        if self.waits:
            at, wait, _, _ = min(self.waits.values(), key=lambda pair: pair[0])
            notices.append({"kind": "input", "since": iso(at), "label": wait["request"]})
        return notices


class Office:
    def __init__(self, home, kanban, aliases, roles):
        self.home, self.kanban = home, kanban
        self.aliases, self.roles = aliases, roles
        self.people = {}
        self.activity = {}
        self.cards = {}
        self.links = {}
        self.traces = OrderedDict()
        self.moves = {}
        self.meetings = Meetings()
        self.totals = {}
        self.observing = False

    def scan(self, now):
        try:
            found = profiles(self.home)
        except OSError as error:
            logger.warning("Profile discovery failed (%s)", type(error).__name__)
            found = {}
        self.observing = bool(found)
        if not found:
            self.meetings.discover([])
            self.meetings.refresh(now)
            logger.warning("No readable Hermes profile found")
            return []
        self.people = {
            opaque(name): metadata(name, home, self.aliases, self.roles) for name, home in found.items()
        }
        self.activity = {key: self.activity.get(key) or Activity() for key in self.people}
        self.meetings.discover(
            [self.home / "shared-state.db", *(path / "state.db" for path in found.values())]
        )
        self.meetings.refresh(now)
        events = []
        self.totals = {"done": None, "failed": None, "running": None}
        self.links.clear()
        try:
            if self.kanban.is_file():
                rows, counts, archived = board(self.kanban, now)
                current = {}
                running = 0
                for card, seen, signal, link in rows:
                    key = card["id"]
                    owner = card.get("assignee")
                    previous = self.cards.get(key)
                    if previous and owner and signal and signal["kind"] == "assigned":
                        old = previous[0].get("assignee")
                        if (
                            old in self.people
                            and owner in self.people
                            and old != owner
                            and now - signal["created_at"] <= 16
                        ):
                            self.moves[old] = (signal["created_at"], owner, card["title"], now)
                    at = now
                    if card["status"] == "running":
                        at = seen if isinstance(seen, (float, int)) and 0 < seen <= now else 0
                        if now - at > 60:
                            running = None
                        elif running is not None:
                            running += 1
                    if "input" in card and "since" not in card["input"]:
                        prior = previous[0].get("input", {}) if previous else {}
                        card["input"]["since"] = prior.get("since", iso(now))
                    current[key] = (card, at, signal)
                    trace = (owner, link)
                    if link and owner and card["status"] == "running":
                        self.links[trace] = key
                    events.append(self.task_snapshot(card, at, trace))
                for key in self.cards.keys() & set(archived):
                    archived_card = {**self.cards[key][0], "status": "archived"}
                    archived_card.pop("input", None)
                    events.append(("task.snapshot", now, archived_card, None))
                self.cards = current
                self.totals = {**counts, "running": running}
            else:
                self.cards.clear()
        except (OSError, sqlite3.Error, ValueError, TypeError, OverflowError) as error:
            logger.warning("Kanban unavailable (%s)", type(error).__name__)
            self.cards.clear()
        return events + [self.snapshot(key, now) for key in self.people] + [self.day(now)]

    def task_snapshot(self, card, observed, trace):
        if trace in self.traces:
            steps = [*self.traces[trace], *card.get("steps", [])]
            steps.sort(key=lambda step: step["at"], reverse=True)
            card = {**card, "steps": steps}
        return ("task.snapshot", observed, card, None)

    def record_step(self, profile, work, step):
        if not identifier(work) or step["kind"] not in ("thinking", "working", "attempt_failed", "tool", "returned"):
            return None
        trace = (profile, work)
        # A dispatcher can start a new run between the 15-second board scans.
        self.traces.setdefault(trace, deque(maxlen=16)).appendleft(step)
        self.traces.move_to_end(trace)
        if len(self.traces) > 500:
            self.traces.popitem(last=False)
        current = self.cards.get(self.links.get(trace))
        if current:
            return self.task_snapshot(current[0], current[1], trace)
        return None

    def refresh_meetings(self, now):
        changed = self.meetings.refresh(now)
        return [self.snapshot(profile, now) for profile in changed if profile in self.people]

    def observe(self, event, now):
        if not isinstance(event, dict):
            return []
        profile = event.get("profile")
        at = event.get("at")
        if not identifier(profile) or profile not in self.people or type(at) not in (int, float):
            return []
        if not math.isfinite(at) or not 0 <= now - at <= 60:
            return []
        if event.get("kind") == "room":
            if type(event.get("generation")) is int and all(
                identifier(event.get(k)) for k in ("room", "member", "task")
            ):
                self.meetings.pulse(event, at)
                return self.refresh_meetings(now)
            return []
        if not self.activity[profile].observe(event, at):
            return []
        step = observer_step(event, at)
        task = self.record_step(profile, event.get("work"), step)
        snapshot = self.snapshot(profile, now)
        events = [snapshot]
        if task:
            events.append(task)
        # The selected office state can belong to a different concurrent turn.
        if event.get("session"):
            entry = {**step, "sessionId": event["session"]}
            if task:
                entry["task"] = task[2]["title"]
            else:
                entry.pop("command", None)
            if event["kind"] == "ask":
                entry["code"] = event["reason"]
            elif event["kind"] == "end":
                if event.get("error") in TURN_ERRORS:
                    entry.update(outcome="error", code=event["error"])
                elif event.get("completed") is True:
                    entry["outcome"] = "ok"
            elif event["kind"] == "returned" and event.get("error") == "tool":
                entry["outcome"] = "error"
            snapshot[2]["sessionStep"] = entry
        if event["kind"] in ("ask", "answer"):
            events.append(self.day(now))
        return events

    def snapshot(self, profile, now):
        activity = self.activity[profile]
        at, state, session, work = activity.state(now)
        info = dict(self.people[profile])
        notices = activity.notices(now)
        if notices:
            info["notices"] = notices
        if activity.last_error:
            info["lastError"] = activity.last_error
        assigned = [row for row in self.cards.values() if row[0].get("assignee") == profile]
        move = self.moves.get(profile)
        if state["kind"] != "waiting" and move and 0 <= now - move[3] < 15 and move[0] >= at:
            at, state = move[0], {"kind": "handoff", "target": move[1]}
            session, work = None, None
            info["task"] = move[2]
        for card, seen, signal in assigned:
            if (
                card["status"] == "blocked"
                and signal
                and signal["kind"] == "gave_up"
                and state["kind"] != "waiting"
                and 0 <= now - signal["created_at"] <= 60
                and signal["created_at"] > at
            ):
                at = signal["created_at"]
                info["lastError"] = "@space:failed"
                info["task"] = card["title"]
                state = {"kind": "error", "reason": info["lastError"]}
                session, work = None, None
            if card["status"] == "running" and 0 < seen <= now:
                # A board heartbeat cannot renew a session or identify a concurrent turn.
                if session or work:
                    if self.links.get((profile, work)) == card["id"]:
                        info["task"] = card["title"]
                    continue
                if seen > at and (state["kind"] in ("unknown", "idle", "working") or now - at > 60):
                    at, state = seen, {"kind": "working"}
                if now - seen <= 60 and state["kind"] in ("working", "thinking", "tool"):
                    info.setdefault("task", card["title"])
        meeting = self.meetings.active.get(profile)
        urgent = state["kind"] in ("waiting", "error") and 0 <= now - at <= 60
        if meeting and 0 <= now - meeting <= 60 and not urgent:
            at, state = meeting, {"kind": "meeting"}
            session = None
            info["task"] = "@space:discussion"
        if session:
            info["activeSessionId"] = session
        if "command" in state and "task" not in info:
            state = {"kind": "tool", "tool": state["tool"]}
        visitors = [{"id": key, "role": "@space:visitor"} for key in list(activity.children)[:12]]
        return ("agent.snapshot", at or now, {**info, "state": state, "visitors": visitors}, profile)

    def day(self, now):
        states = [self.snapshot(key, now)[2]["state"]["kind"] for key in self.people]
        waiting = states.count("waiting") + sum(
            1 for card, at, _ in self.cards.values()
            if "input" in card and card["assignee"] in self.people and 0 <= now - at <= 60
        )
        if not waiting and all(s == "unknown" for s in states):
            waiting = None
        return (
            "day.snapshot",
            now,
            {
                **self.totals,
                "waiting": waiting,
                "day": datetime.fromtimestamp(now, ZONE).date().isoformat(),
            },
            None,
        )
