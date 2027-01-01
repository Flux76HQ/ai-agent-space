"""Read session counters locally. Only the optional timer invokes Hermes for account limits."""

import json
import logging
import os
import re
import sqlite3
import subprocess
import tempfile
import time
from datetime import datetime, timedelta
from itertools import groupby
from pathlib import Path

from metadata import ZONE, document, iso, opaque, profiles, reader

logger = logging.getLogger("space.usage")
CACHE = Path.home() / ".local/state/ai-agent-space/limits.json"
PROVIDERS = {
    "anthropic": ("claude", "oauth_usage_api", {
        "Current session": "session", "Current week": "week",
        "Sonnet week": "sonnet", "Opus week": "opus",
    }),
    "openai-codex": ("gpt", "usage_api", {"Session": "session", "Weekly": "week"}),
}
# The portal sums three model families for up to 500 profiles as safe integers.
MAX_COUNT = (2**53 - 1) // 1500


def family(model, provider):
    name = model.strip().lower().split("/")[-1] if isinstance(model, str) else ""
    if re.match(r"^(?:claude|sonnet|opus|haiku)(?:[-_. ]|$)", name):
        return "other" if provider == "openai-codex" else "claude"
    if re.match(r"^(?:gpt|codex|o[134])(?:[-_. ]|$)", name):
        return "other" if provider == "anthropic" else "gpt"
    return "other"


def tokens(incoming, outgoing):
    if any(type(n) is not int or n < 0 for n in (incoming, outgoing)):
        raise ValueError("Invalid usage counter")
    return incoming + outgoing


def counters(path, now):
    midnight = datetime.fromtimestamp(now, ZONE).replace(hour=0, minute=0, second=0, microsecond=0)
    cutoffs = {key: (midnight - timedelta(days=days)).timestamp()
               for key, days in (("today", 0), ("week", 6), ("month", 29))}
    cutoffs["all"] = 0
    periods = {key: {"claude": 0, "gpt": 0, "other": 0} for key in cutoffs}
    with reader(path) as db:
        deadline = time.monotonic() + 0.5
        db.set_progress_handler(lambda: int(time.monotonic() > deadline), 10000)
        session_cols = {r[1] for r in db.execute("PRAGMA table_info(sessions)")}
        routes = {r[1] for r in db.execute("PRAGMA table_info(session_model_usage)")}
        provider = "s.billing_provider" if "billing_provider" in session_cols else "NULL"
        mode = "s.billing_mode" if "billing_mode" in session_cols else "NULL"
        query = f"""SELECT s.id, s.started_at, s.input_tokens, s.output_tokens, s.model,
                           {provider} AS provider, {mode} AS mode"""
        if {"session_id", "model", "billing_provider", "input_tokens", "output_tokens", "task"} <= routes:
            # Auxiliary calls have their own ledger outside the session totals.
            route_mode = "u.billing_mode" if "billing_mode" in routes else "NULL"
            query += f""", u.model AS route_model, u.billing_provider AS route_provider,
                           {route_mode} AS route_mode, u.input_tokens AS route_input,
                           u.output_tokens AS route_output
                        FROM sessions s LEFT JOIN session_model_usage u
                        ON u.session_id=s.id AND u.task IN ('','voice_chat')"""
        else:
            query += ", NULL AS route_input, NULL AS route_output FROM sessions s"
        rows = db.execute(query + " ORDER BY s.id")
        for _, group in groupby(rows, lambda r: r["id"]):
            split = {"claude": 0, "gpt": 0, "other": 0}
            included = {}
            route_input = route_output = 0
            for row in group:
                if row["route_input"] is not None or row["route_output"] is not None:
                    key = family(row["route_model"], row["route_provider"])
                    amount = tokens(row["route_input"], row["route_output"])
                    route_input += row["route_input"]
                    route_output += row["route_output"]
                    split[key] += amount
                    if row["route_mode"] == "subscription_included" and key != "other":
                        included[key] = included.get(key, 0) + amount
            started = row["started_at"]
            if type(started) not in (float, int) or not started > 0:
                raise ValueError("Invalid session time")
            if started > now:
                continue
            total = tokens(row["input_tokens"], row["output_tokens"])
            accounted = sum(split.values())
            if route_input > row["input_tokens"] or route_output > row["output_tokens"]:
                split = {"claude": 0, "gpt": 0, "other": total}
                included.clear()
            elif not accounted:
                key = family(row["model"], row["provider"])
                split[key] = total
                if row["mode"] == "subscription_included" and key != "other":
                    included[key] = total
            else:
                split["other"] += total - accounted
            for period, cutoff in cutoffs.items():
                if started >= cutoff:
                    for key, value in split.items():
                        periods[period][key] += value
                    for key, amount in included.items():
                        field = key + "Included"
                        periods[period][field] = periods[period].get(field, 0) + amount
    if max(periods["all"].values()) > MAX_COUNT:
        raise ValueError("Usage out of range")
    return periods


def timestamp(value):
    if not isinstance(value, str):
        raise ValueError("Missing timestamp")
    parsed = datetime.fromisoformat(value.replace("Z", "+00:00"))
    if parsed.tzinfo is None:
        raise ValueError("Missing UTC offset")
    return parsed.timestamp()


def clean_limits(provider, raw, now):
    """Rebuild only known fields. Never relay plan names, details or CLI output."""
    _, source, labels = PROVIDERS[provider]
    if not isinstance(raw, dict) or raw.get("provider") != provider or raw.get("source") != source:
        return None
    if raw.get("unavailable_reason") or not isinstance(raw.get("windows"), list):
        return None
    fetched = timestamp(raw.get("fetched_at"))
    if not 0 <= now - fetched <= 900:
        return None
    result = {"at": iso(fetched)}
    for window in raw["windows"]:
        if not isinstance(window, dict):
            continue
        key = labels.get(window.get("label"))
        used = window.get("used_percent")
        if not key or type(used) not in (int, float) or not 0 <= used <= 100:
            continue
        if key in result:
            raise ValueError("Ambiguous quota window")
        entry = {"used": used}
        if window.get("resets_at") is not None:
            reset = timestamp(window["resets_at"])
            if reset <= now:
                continue
            entry["resetsAt"] = iso(reset)
        result[key] = entry
    return result if len(result) > 1 else None


def read_limits(path, now):
    try:
        if not path.is_file():
            return {}
        info = path.stat()
        if info.st_uid != os.getuid() or info.st_mode & 0o077:
            raise PermissionError("Private quota file required")
        raw = json.loads(document(path, 8192))
        if not isinstance(raw, dict):
            raise ValueError("Invalid cache")
    except (OSError, ValueError, RecursionError) as error:
        logger.warning("Quota cache unavailable (%s)", type(error).__name__)
        return {}
    limits = {}
    for provider, (key, _, _) in PROVIDERS.items():
        try:
            value = clean_limits(provider, raw.get(key), now)
            if value:
                limits[key] = value
        except (ValueError, TypeError, OSError, OverflowError):
            logger.warning("Invalid quota data for %s", key)
    return limits


def usage_snapshot(home, now, stopping=None):
    found = profiles(home)
    if not 1 <= len(found) <= 500:
        raise ValueError("Usage profile count outside supported range")
    agents = []
    for name, folder in found.items():
        if stopping is not None and stopping.is_set():
            raise InterruptedError("Usage scan stopped")
        item = {"agentId": opaque(name)}
        path = folder / "state.db"
        try:
            if path.is_file():
                item["periods"] = counters(path, now)
        except (OSError, sqlite3.Error, ValueError, TypeError, OverflowError) as error:
            logger.warning("Usage unavailable for %s (%s)", item["agentId"], type(error).__name__)
        agents.append(item)
    return ("usage.snapshot", now, {
        "day": datetime.fromtimestamp(now, ZONE).date().isoformat(),
        "agents": agents, "limits": read_limits(CACHE, now),
    }, None)


def refresh_limits():
    hermes = Path.home() / ".local/bin/hermes"
    cache = {}
    for provider, (key, source, labels) in PROVIDERS.items():
        try:
            result = subprocess.run(
                [str(hermes), "-p", "default", "usage", "--provider", provider, "--json"],
                stdin=subprocess.DEVNULL, stdout=subprocess.PIPE, stderr=subprocess.DEVNULL,
                check=True, timeout=40,
            )
            report = clean_limits(provider, json.loads(result.stdout), time.time())
            if not report:
                logger.warning("No reported allowance for %s", key)
                continue
            cache[key] = {
                "provider": provider, "source": source, "fetched_at": report["at"],
                "windows": [{"label": label, "used_percent": report[code]["used"],
                             "resets_at": report[code].get("resetsAt")}
                            for label, code in labels.items() if code in report],
            }
        except (OSError, ValueError, TypeError, OverflowError, RecursionError, subprocess.SubprocessError) as error:
            logger.warning("Quota unavailable for %s (%s)", key, type(error).__name__)
    CACHE.parent.mkdir(mode=0o700, parents=True, exist_ok=True)
    with tempfile.NamedTemporaryFile(mode="w", dir=CACHE.parent, delete=False) as temp:
        json.dump(cache, temp, allow_nan=False)
    os.replace(temp.name, CACHE)
    return bool(cache)


if __name__ == "__main__":
    os.umask(0o077)
    raise SystemExit(0 if refresh_limits() else 1)
