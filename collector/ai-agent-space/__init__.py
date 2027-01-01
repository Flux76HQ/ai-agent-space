"""Hermes SDK adapter. Never perform remote I/O or return a directive here."""

import hashlib
import json
import os
import socket
import time
from functools import lru_cache
from pathlib import Path

from hermes_sdk import Plugin, gateway, model, subagent, tool, turn
from hermes_sdk import input as human

plugin = Plugin()
SOCKET = str(Path.home() / ".local/state/ai-agent-space/observer.sock")
COMMANDS = (
    "npm run build", "npm run lint", "npm run test", "npm test", "npm ci", "npm install",
    "git status", "git diff", "git log", "git add", "git commit", "git push", "git fetch",
    "gh pr view", "gh pr checks", "gh pr list", "gh run view", "gh run list",
    "python -m pytest", "python3 -m pytest", "uv run pytest", "pytest", "python", "python3",
    "docker compose", "docker build", "dotnet build", "dotnet test", "go test", "cargo test",
    "npx playwright test", "pnpm test", "pnpm build", "node", "bash", "sh", "rg", "ls", "pwd",
)


def opaque(value):
    if not isinstance(value, str) or not value:
        return ""
    return hashlib.sha256(value[:512].encode()).hexdigest()[:24]


def send(kind, ctx, event):
    # Never serialize an SDK object: even observer objects may contain prompts.
    if getattr(event, "platform", None) == "subagent":
        return
    data = {
        "profile": opaque(ctx.services.profile),
        "at": time.time(),
        "kind": kind,
        "session": opaque(
            getattr(event, "session_id", None) or getattr(event, "parent_session_id", None)
        ),
        "turn": opaque(getattr(event, "turn_id", None) or getattr(event, "parent_turn_id", None)),
    }
    if kind in ("tool", "returned", "thinking", "working", "attempt_failed"):
        board = os.environ.get("HERMES_KANBAN_DB")
        task = os.environ.get("HERMES_KANBAN_TASK")
        run = os.environ.get("HERMES_KANBAN_RUN_ID")
        if board and task and run and not os.environ.get("HERMES_DELEGATED_CHILD_CONTEXT"):
            identity = f"{board}\n{task}\n{run}"
            if len(identity) <= 512:
                data["work"] = opaque(identity)
    if kind in ("ask", "answer"):
        data["id"] = opaque(event.request_id)
        data["reason"] = event.kind if event.kind in ("sudo", "clarify", "approval") else "input"
    elif kind in ("join", "leave"):
        data["id"] = opaque(event.child_session_id)
    elif kind in ("tool", "returned"):
        data["id"] = opaque(event.tool_call_id)
        name = event.tool_name
        if name in ("terminal", "process_manage"):
            data["tool"] = "terminal"
        elif name in ("read_file", "write_file", "patch", "search_files"):
            data["tool"] = "files"
        elif name.startswith("browser_") or name in ("web_search", "web_extract"):
            data["tool"] = "browser"
        elif name.startswith(("github_", "mcp_github_")):
            data["tool"] = "github"
        if "work" in data:
            if name in ("read_file", "write_file", "patch", "search_files", "process_manage"):
                data["action"] = name
            if name == "terminal":
                args = getattr(event, "args", None)
                raw = args.get("command") if isinstance(args, dict) else None
                if isinstance(raw, str):
                    # Only a literal from this fixed list may leave the plugin.
                    for prefix in COMMANDS:
                        if raw == prefix or raw.startswith(prefix + " "):
                            data["command"] = prefix + (" …" if raw != prefix else "")
                            break
            if kind == "returned":
                if event.status in ("ok", "error", "cancelled", "blocked"):
                    data["outcome"] = event.status
                ms = getattr(event, "duration_ms", None)
                if type(ms) in (float, int) and 0 <= ms <= 86400000:
                    data["ms"] = int(ms)
        if kind == "returned" and event.status == "error":
            data["error"] = "tool"
    elif kind == "end":
        if event.failed:
            data["error"] = (
                event.failure_class
                if event.failure_class
                in ("rate_limit", "billing", "timeout", "server_error", "overloaded")
                else "failed"
            )
        data["completed"] = event.completed is True and not event.interrupted
    emit(data)


def emit(data):
    try:
        with socket.socket(socket.AF_UNIX, socket.SOCK_DGRAM) as channel:
            channel.setblocking(False)
            channel.sendto(json.dumps(data).encode(), SOCKET)
    except OSError:
        # The daemon may be restarting or its socket full. Never wait or retry here.
        return


@lru_cache(maxsize=256)
def room_pulse(profile, room, member, task, generation, bucket):
    # A streamed answer may have thousands of deltas. Send one liveness
    # observation per attempt per five-second window, never the event body.
    emit(
        {
            "kind": "room",
            "at": time.time(),
            "profile": profile,
            "room": room,
            "member": member,
            "task": task,
            "generation": generation,
        }
    )


@plugin.on(gateway.room.member_activity)
def in_discussion(ctx, event):
    if event.kind not in (
        "tool.started",
        "tool.completed",
        "message.delta",
        "message.interim",
        "reasoning.delta",
        "request.opened",
    ):
        return
    generation = str(event.execution_generation)
    if not event.task_id or not generation.isdecimal() or len(generation) > 18:
        return
    room_pulse(
        opaque(ctx.services.profile),
        opaque(event.room_id),
        opaque(event.member_id),
        opaque(event.task_id),
        int(generation),
        int(time.monotonic() // 5),
    )


@plugin.on(model.request.started)
def thinking(ctx, event):
    send("thinking", ctx, event)


@plugin.on(model.request.finished)
def responded(ctx, event):
    send("working", ctx, event)


@plugin.on(model.request.failed)
def retry(ctx, event):
    send("attempt_failed", ctx, event)


@plugin.on(tool.started)
def started(ctx, event):
    send("tool", ctx, event)


@plugin.on(tool.finished)
def finished(ctx, event):
    send("returned", ctx, event)


@plugin.on(human.requested)
def asked(ctx, event):
    send("ask", ctx, event)


@plugin.on(human.resolved)
def resolved(ctx, event):
    send("answer", ctx, event)


@plugin.on(subagent.started)
def joined(ctx, event):
    send("join", ctx, event)


@plugin.on(subagent.stopped)
def departed(ctx, event):
    send("leave", ctx, event)


@plugin.on(turn.reply_ready)
def reply_ready(ctx, event):
    # A question mark is a hint, not proof that the agent is blocked.
    if (
        event.platform == "discord"
        and event.session_id
        and event.assistant_response.rstrip().endswith("?")
    ):
        send("question", ctx, event)


@plugin.on(turn.end)
def ended(ctx, event):
    send("end", ctx, event)
