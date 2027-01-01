"""Read-only Hermes 1.1.1 metadata. No message, task body or run output queries."""

import hashlib
import json
import logging
import math
import re
import sqlite3
from contextlib import closing, contextmanager
from datetime import datetime, timezone
from zoneinfo import ZoneInfo

import yaml

ZONE = ZoneInfo("Europe/Amsterdam")
logger = logging.getLogger("space.metadata")
PROFILE = re.compile(r"[a-z0-9][a-z0-9_-]{0,63}")
IDENTITY = ("config.yaml", ".env", "SOUL.md", "profile.yaml", "auth.json", "state.db")
UNSAFE = re.compile(
    r"[\x00-\x1f\x7f-\x9f$=`\\{}<>@]|://|www\.|"
    r"(?:bearer|authorization|cookie|password|passwd|secret|token|private[ _-]?key|"
    r"api[ _-]?key|access[ _-]?key|credentials?|otp|environment|\benv\b|\bbasic\b)|"
    r"(?:gh[pousr]_|github_pat_|glpat-|sk[-_]|xox[baprs]-|AKIA|ASIA|eyJ|-----BEGIN)|"
    r"(?-i:[A-Z][A-Z0-9]*_[A-Z0-9_]+)|[a-zA-Z0-9_+/-]{24,}|\d{8,}",
    re.IGNORECASE,
)
STATUSES = {"triage", "todo", "ready", "running", "blocked", "review", "done", "archived"}


def opaque(value):
    return hashlib.sha256(str(value)[:512].encode()).hexdigest()[:24]


def summary(value, fallback=None, limit=96):
    if not isinstance(value, str) or UNSAFE.search(value) or not value.isprintable():
        return fallback
    clean = " ".join(value.split())
    if not clean or len(clean.encode("utf-16-le")) > 2 * limit:
        return fallback
    return clean


def iso(when):
    return (
        datetime.fromtimestamp(when, timezone.utc)
        .isoformat(timespec="milliseconds")
        .replace("+00:00", "Z")
    )


def profiles(home):
    result = {}
    if any((home / marker).is_file() for marker in IDENTITY):
        result["default"] = home
    folder = home / "profiles"
    if folder.is_dir() and not folder.is_symlink():
        for path in sorted(folder.iterdir()):
            if (
                path.is_symlink()
                or not path.is_dir()
                or path.name == "default"
                or not PROFILE.fullmatch(path.name)
            ):
                continue
            if any((path / marker).is_file() for marker in IDENTITY):
                result[path.name] = path
    return result


@contextmanager
def reader(path):
    if path.is_symlink() or not path.is_file():
        raise OSError("Expected a local SQLite file")
    with closing(sqlite3.connect(path.as_uri() + "?mode=ro", uri=True, timeout=0)) as db:
        db.row_factory = sqlite3.Row
        db.execute("PRAGMA query_only=ON")
        db.execute("PRAGMA trusted_schema=OFF")
        yield db


def document(path, maximum):
    if path.is_symlink() or path.stat().st_size > maximum:
        raise ValueError("Unsafe metadata file")
    with path.open("rb") as f:
        data = f.read(maximum + 1)
    if len(data) > maximum:
        raise ValueError("Oversize metadata")
    return data


def sessions(path):
    with reader(path) as db:
        rows = db.execute(
            "SELECT id, started_at, title, model, input_tokens, output_tokens "
            "FROM sessions ORDER BY started_at DESC LIMIT 8"
        ).fetchall()
    data = {"sessions": []}
    for row in rows:
        if not isinstance(row["started_at"], (int, float)):
            continue
        session = {
            "id": opaque(row["id"]),
            "at": iso(row["started_at"]),
            "title": summary(row["title"], "@space:session"),
        }
        model = summary(row["model"])
        if model:
            session["model"] = model
        counts = (row["input_tokens"], row["output_tokens"])
        if all(type(n) is int and n >= 0 for n in counts) and sum(counts) < 2**53:
            session["tokens"] = sum(counts)
        data["sessions"].append(session)
        if row is rows[0]:
            data["usageSince"] = session["at"]
            for field in ("model", "tokens"):
                if field in session:
                    data[field] = session[field]
    return data


def jobs(path):
    if path.parent.is_symlink():
        raise ValueError("Linked cron folder")
    records = json.loads(document(path, 8 * 1024 * 1024))["jobs"]
    if not isinstance(records, list):
        raise TypeError("Unknown cron schema")
    items = []
    for job in records:
        if not isinstance(job, dict) or job.get("enabled") is False or not job.get("next_run_at"):
            continue
        try:
            next_run = datetime.fromisoformat(job["next_run_at"].replace("Z", "+00:00"))
        except (ValueError, TypeError, AttributeError):
            logger.warning("Skipping invalid scheduled timestamp")
            continue
        if next_run.tzinfo is None:
            logger.warning("Skipping scheduled timestamp without offset")
            continue
        name = summary(job.get("name"))
        # A job name can be derived from the prompt. Do not export such excerpts.
        prompt = job.get("prompt")
        if (
            name
            and isinstance(prompt, str)
            and name.rstrip(".…").casefold() in " ".join(prompt.split()).casefold()
        ):
            name = None
        result = {
            "ok": "ok",
            "error": "error",
            "blocked_config": "error",
            "delivery_failed": "error",
        }.get(job.get("last_status"), "unknown")
        item = {"name": name or "@space:job", "next": iso(next_run.timestamp()), "result": result}
        if isinstance(job.get("id"), str) and 0 < len(job["id"]) <= 512:
            item["id"] = opaque(job["id"])
        items.append(item)
    return sorted(items, key=lambda item: item["next"])[:12]


def metadata(name, home, aliases, roles):
    result = {"name": summary(name, "@space:agent"), "sessions": [], "jobs": []}
    for part in ("profile.yaml", "state.db", "cron/jobs.json"):
        path = home / part
        try:
            if not path.is_file():
                continue
            if part == "profile.yaml":
                doc = yaml.safe_load(document(path, 65536))
                if isinstance(doc, dict):
                    result["name"] = summary(doc.get("display_name"), result["name"])
            elif part == "state.db":
                result.update(sessions(path))
            else:
                result["jobs"] = jobs(path)
        except (
            OSError,
            ValueError,
            TypeError,
            KeyError,
            OverflowError,
            sqlite3.Error,
            yaml.YAMLError,
        ) as error:
            logger.warning(
                "Unavailable %s for profile %s (%s)", part, opaque(name), type(error).__name__
            )
    result["name"] = summary(aliases.get(name), result["name"])
    role = summary(roles.get(name))
    if role:
        result["role"] = role
    return result


def event_label(payload, field, needs_input=False):
    if not isinstance(payload, str):
        return None
    try:
        event = json.loads(payload)
    except (ValueError, RecursionError):
        logger.warning("Skipping malformed task metadata")
        return None
    if not isinstance(event, dict) or (needs_input and event.get("kind") != "needs_input"):
        return None
    reason = summary(event.get(field), limit=140)
    if reason and not re.search(
        r"(?i)\b(?:password|wachtwoord|passphrase|pincode|geheim|sleutel|sleutelcode|"
        r"api[ -]?sleutel|toegangscode|pin|prompt|stdout|stderr|output)\b|/[\w.]",
        reason,
    ):
        return reason
    return None


def block_request(payload):
    return event_label(payload, "reason", needs_input=True)


STEP_FIELDS = {
    "heartbeat": "note", "review_requested": "summary", "completed": "summary",
    "changes_requested": "reason", "blocked": "reason",
}
STEP_KINDS = set(STEP_FIELDS) | {
    "created", "assigned", "claimed", "spawned", "commented", "unblocked",
    "dependency_wait", "block_loop_detected", "crashed", "timed_out", "gave_up",
}


def task_steps(db, task, now):
    # The board indexes (task_id, created_at). Bound each card separately so
    # one noisy worker cannot evict the entire history of another task.
    recent = db.execute("""
        SELECT kind, created_at, run_id,
               CASE WHEN kind IN ('heartbeat','completed','review_requested','changes_requested','blocked')
                     AND length(CAST(payload AS BLOB)) <= 4096 THEN payload END AS detail
        FROM task_events WHERE task_id=? AND created_at BETWEEN 1 AND ?
        AND (kind!='heartbeat' OR payload IS NOT NULL)
        ORDER BY created_at DESC, id DESC LIMIT 16
    """, (task, now)).fetchall()
    steps = []
    for item in recent:
        kind = item["kind"]
        if kind not in STEP_KINDS:
            continue
        note = event_label(item["detail"], STEP_FIELDS[kind]) if kind in STEP_FIELDS else None
        if kind == "heartbeat" and not note:
            continue
        step = {"kind": kind, "at": iso(item["created_at"])}
        if note:
            step["note"] = note
        steps.append(step)
        if len(steps) == 8:
            break
    latest = next((item["run_id"] for item in recent if item["run_id"] is not None), None)
    return steps, latest


def task_elapsed(db, tasks, now):
    if not tasks:
        return {}
    if not db.execute("SELECT 1 FROM sqlite_master WHERE type='table' AND name='task_runs'").fetchone():
        logger.warning("Task run timings unavailable: task_runs table is missing")
        return {}
    by_id = {task["id"]: task for task in tasks}
    totals = {task["id"]: 0 for task in tasks if task["started_at"] is None}
    invalid = set()
    marks = ",".join("?" for _ in by_id)
    runs = db.execute(
        f"SELECT id, task_id, started_at, ended_at, last_heartbeat_at FROM task_runs WHERE task_id IN ({marks})",
        tuple(by_id),
    )
    for run in runs:
        key = run["task_id"]
        task = by_id[key]
        start, end = run["started_at"], run["ended_at"]
        if end is None:
            if task["status"] != "running" or run["id"] != task["current_run_id"]:
                invalid.add(key)
                continue
            heartbeat = run["last_heartbeat_at"] or task["last_heartbeat_at"]
            if heartbeat is None:
                end = start
            elif (
                type(heartbeat) not in (int, float) or not math.isfinite(heartbeat)
                or type(start) not in (int, float) or not start <= heartbeat <= now
            ):
                invalid.add(key)
                continue
            else:
                end = now if now - heartbeat <= 60 else heartbeat
        if (
            any(type(n) not in (int, float) or not math.isfinite(n) for n in (start, end))
            or not 0 < start <= end <= now
        ):
            invalid.add(key)
            continue
        totals[key] = totals.get(key, 0) + end - start
    if invalid:
        logger.warning("Skipping invalid or unconfirmed task run timings")
    return {
        key: int(seconds) for key, seconds in totals.items()
        if key not in invalid and 0 <= seconds < 2**53
    }


def board(path, now):
    today = datetime.fromtimestamp(now, ZONE)
    midnight = int(today.replace(hour=0, minute=0, second=0, microsecond=0).timestamp())
    with reader(path) as db:
        rows = db.execute("""
            SELECT t.id, t.title, t.assignee, t.priority, t.status, t.block_kind, t.started_at,
                   t.last_heartbeat_at, t.current_run_id, e.created_at AS blocked_at,
                   CASE WHEN length(CAST(e.payload AS BLOB)) <= 4096 THEN e.payload END AS block_payload
            FROM tasks t LEFT JOIN task_events e ON e.id = CASE
                WHEN t.status='blocked' AND t.block_kind='needs_input' THEN (
                    SELECT id FROM task_events WHERE task_id=t.id AND kind='blocked'
                    ORDER BY id DESC LIMIT 1
                ) END
            WHERE t.status != 'archived'
            ORDER BY t.status IN ('running','blocked') DESC, t.status!='done' DESC, t.created_at DESC LIMIT 500
        """).fetchall()
        timelines = {row["id"]: task_steps(db, row["id"], now) for row in rows}
        elapsed = task_elapsed(db, rows, now)
        archived = [
            opaque(row[0])
            for row in db.execute(
                "SELECT id FROM tasks WHERE status='archived' ORDER BY created_at DESC LIMIT 500"
            )
        ]
        totals = db.execute(
            """
            SELECT count(DISTINCT CASE WHEN kind='completed' THEN task_id END) AS done,
                   count(DISTINCT CASE WHEN kind='gave_up' THEN task_id END) AS failed
            FROM task_events WHERE created_at BETWEEN ? AND ? AND kind IN ('completed','gave_up')
        """,
            (midnight, now),
        ).fetchone()
        recent = db.execute(
            """
            SELECT task_id, kind, created_at FROM task_events
            WHERE created_at BETWEEN ? AND ? AND kind IN ('assigned','blocked','gave_up')
            ORDER BY id DESC LIMIT 500
        """,
            (now - 60, now),
        ).fetchall()
    signals = {}
    for event in recent:
        signals.setdefault(event["task_id"], event)
    cards = []
    for row in rows:
        if row["status"] not in STATUSES:
            continue
        card = {
            "id": opaque(row["id"]),
            "title": summary(row["title"], "@space:task"),
            "priority": max(-1000000, min(1000000, int(row["priority"] or 0))),
            "status": row["status"],
        }
        if row["id"] in elapsed:
            card["elapsedSeconds"] = elapsed[row["id"]]
        if row["assignee"] and PROFILE.fullmatch(row["assignee"]):
            card["assignee"] = opaque(row["assignee"])
        signal = signals.get(row["id"])
        seen = row["last_heartbeat_at"] or row["started_at"]
        if card.get("assignee") and row["status"] == "blocked" and row["block_kind"] == "needs_input":
            since = row["blocked_at"]
            card["input"] = {}
            if isinstance(since, (int, float)) and 0 < since <= now:
                card["input"]["since"] = iso(since)
            request = block_request(row["block_payload"])
            if request and request != card["title"]:
                card["input"]["request"] = request
        steps, last_run = timelines[row["id"]]
        if steps:
            card["steps"] = steps
        run = row["current_run_id"] or last_run
        identity = f"{path}\n{row['id']}\n{run}"
        link = opaque(identity) if run is not None and len(identity) <= 512 else None
        cards.append((card, seen, signal, link))
    return cards, dict(totals), archived
