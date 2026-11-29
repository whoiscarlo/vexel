"""Reading and writing call.json, the contract with the Go server.

Field names match Go's calls.Call. Every write goes to a unique temp file in the
call folder and is then renamed over call.json, so neither side ever reads half
a file. Go names its temp files the same way (.call-*.json.tmp), and unique names
mean the two never overwrite each other's.
"""

import json
import logging
import os
import tempfile
from dataclasses import dataclass
from datetime import datetime, timedelta
from pathlib import Path

from notes.config import LATE_CHUNK_SECONDS

CALL_FILE_NAME = "call.json"

STATUS_COMPLETE = "complete"
STATUS_NOTES_RUNNING = "notes-running"
STATUS_NOTES_DONE = "notes-done"
STATUS_NOTES_FAILED = "notes-failed"

logger = logging.getLogger(__name__)


@dataclass(frozen=True)
class Call:
    id: str
    status: str
    people: tuple[str, ...]
    started_at: datetime
    ended_at: datetime | None
    notes_error: str
    note_path: str


def get_call(call_dir: Path) -> Call:
    raw = get_raw_call(call_dir)
    ended_at = raw.get("endedAt")
    return Call(
        id=raw["id"],
        status=raw["status"],
        people=tuple(raw.get("people") or ()),
        started_at=datetime.fromisoformat(raw["startedAt"]),
        ended_at=datetime.fromisoformat(ended_at) if ended_at else None,
        notes_error=raw.get("notesError", ""),
        note_path=raw.get("notePath", ""),
    )


def get_next_complete_call(calls_dir: Path, now: datetime) -> Call | None:
    """The oldest complete call whose late-chunk window has passed, or None."""
    ready_calls = [call for call in get_all_calls(calls_dir) if is_ready_for_notes(call, now)]
    if not ready_calls:
        return None
    return min(ready_calls, key=get_call_start)


def is_ready_for_notes(call: Call, now: datetime) -> bool:
    if call.status != STATUS_COMPLETE or call.ended_at is None:
        return False
    late_chunk_window = timedelta(seconds=LATE_CHUNK_SECONDS)
    return now - call.ended_at >= late_chunk_window


def get_call_start(call: Call) -> datetime:
    return call.started_at


def get_all_calls(calls_dir: Path) -> list[Call]:
    """Every readable call. A folder with a broken call.json is logged and skipped."""
    calls: list[Call] = []
    for call_dir in sorted(calls_dir.iterdir()):
        if not call_dir.is_dir() or call_dir.name.startswith("."):
            continue
        if not (call_dir / CALL_FILE_NAME).exists():
            continue
        try:
            calls.append(get_call(call_dir))
        except (OSError, ValueError, KeyError) as error:
            logger.warning("get_call has failed for %s: %s", call_dir, error)
    return calls


def save_status(call_dir: Path, status: str, notes_error: str = "", note_path: str = "") -> None:
    """Changes only status, notesError and notePath; every other field is kept as Go wrote it."""
    raw = get_raw_call(call_dir)
    updated = {**raw, "status": status, "notesError": notes_error, "notePath": note_path}
    contents = json.dumps(updated, indent=2) + "\n"
    save_file_safely(call_dir / CALL_FILE_NAME, contents)


def get_raw_call(call_dir: Path) -> dict:
    with open(call_dir / CALL_FILE_NAME, encoding="utf-8") as call_file:
        return json.load(call_file)


def save_file_safely(path: Path, contents: str) -> None:
    """Writes a unique temp file next to path, then renames it over path."""
    temp_file = tempfile.NamedTemporaryFile(
        "w", dir=path.parent, prefix=".call-", suffix=".json.tmp", delete=False, encoding="utf-8"
    )
    temp_path = Path(temp_file.name)
    try:
        with temp_file:
            temp_file.write(contents)
        temp_path.chmod(0o644)
        os.replace(temp_path, path)
    except BaseException:
        temp_path.unlink(missing_ok=True)
        raise
