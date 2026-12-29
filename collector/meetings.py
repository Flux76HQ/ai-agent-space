"""Read only local participation metadata from Hermes 1.1.1 hosted Group Chats."""

import logging
import sqlite3

from metadata import opaque, reader

logger = logging.getLogger("space.meetings")

# Member IDs are room-local, not necessarily profile IDs. Keep prompts, replies,
# tool arguments, room names and the full roster inside SQLite.
PARTICIPANTS = """
    SELECT t.room_id, t.thread_id, t.source_event_seq, t.task_id, t.execution_generation,
           t.status, t.started_at, t.terminal_at,
           json_extract(m.value, '$.profile') AS profile,
           json_extract(m.value, '$.member_id') AS member
    FROM hosted_rooms r
    JOIN hosted_room_driver_tasks t ON t.room_id = r.room_id
    JOIN json_each(r.members_json) m
    WHERE r.disbanded_at IS NULL
      AND (t.status = 'running' OR (t.status = 'settled' AND t.terminal_at BETWEEN ? AND ?))
      AND json_extract(m.value, '$.profile') = json_extract(t.payload_json, '$.target_profile')
      AND json_extract(m.value, '$.member_id') = coalesce(
          json_extract(t.payload_json, '$.target_member_id'), json_extract(t.payload_json, '$.target_profile'))
      AND (json_extract(m.value, '$.target') IS NULL OR (
           json_extract(m.value, '$.target.kind') = 'local' AND
           json_extract(m.value, '$.target.profile') = json_extract(m.value, '$.profile')))
"""


class Meetings:
    def __init__(self):
        self.paths = []
        self.candidates = []
        self.pulses = {}
        self.active = {}

    def discover(self, paths):
        self.candidates = paths
        self.paths = []
        for path in paths:
            if not path.is_file() or path.is_symlink():
                continue
            try:
                with reader(path) as db:
                    if db.execute(
                        "SELECT 1 FROM sqlite_master WHERE type='table' AND name='hosted_room_driver_tasks'"
                    ).fetchone():
                        self.paths.append(path)
            except (OSError, sqlite3.Error) as error:
                logger.warning("Room inventory unavailable (%s)", type(error).__name__)

    def pulse(self, event, at):
        # The first group chat can create the room tables between inventory scans.
        if event["profile"] not in self.active and len(self.paths) < len(self.candidates):
            self.discover(self.candidates)
        key = (event["profile"], event["room"], event["member"], event["task"], event["generation"])
        self.pulses[key] = max(at, self.pulses.get(key, 0))

    def refresh(self, now):
        self.pulses = {key: at for key, at in self.pulses.items() if now - at <= 60}
        updated = {}
        for path in self.paths:
            try:
                with reader(path) as db:
                    rows = db.execute(PARTICIPANTS, (now - 60, now)).fetchall()
            except (OSError, sqlite3.Error) as error:
                logger.warning("Room participation unavailable (%s)", type(error).__name__)
                continue
            # A discussion can have serial turns. Earlier speakers remain
            # participants only during a fresh turn of the exact same discussion.
            running = set()
            participants = []
            for row in rows:
                discussion = (row["room_id"], row["thread_id"], row["source_event_seq"])
                profile = opaque(row["profile"])
                at = row["terminal_at"]
                if row["status"] == "running":
                    key = (
                        profile,
                        opaque(row["room_id"]),
                        opaque(row["member"]),
                        opaque(row["task_id"]),
                        row["execution_generation"],
                    )
                    start = row["started_at"]
                    if not isinstance(start, (float, int)) or start > now:
                        continue
                    at = max(start, self.pulses.get(key, 0))
                    if not 0 <= now - at <= 60:
                        continue
                    running.add(discussion)
                if isinstance(at, (int, float)) and 0 <= now - at <= 60:
                    participants.append((discussion, profile, at))
            for discussion, profile, at in participants:
                if discussion in running:
                    updated[profile] = max(at, updated.get(profile, 0))
        changed = {
            key
            for key in self.active.keys() | updated.keys()
            if self.active.get(key) != updated.get(key)
        }
        self.active = updated
        return changed
