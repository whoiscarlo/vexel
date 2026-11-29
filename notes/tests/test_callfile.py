import json
from datetime import datetime, timedelta, timezone
from pathlib import Path

from notes.callfile import (
    STATUS_NOTES_RUNNING,
    get_call,
    get_next_complete_call,
    save_status,
)

NOW = datetime(2026, 10, 23, 12, 0, tzinfo=timezone.utc)


def save_call_file(calls_dir: Path, call_id: str, status: str, ended_minutes_ago: float | None) -> Path:
    call_dir = calls_dir / call_id
    call_dir.mkdir(parents=True)
    ended_at = None if ended_minutes_ago is None else (NOW - timedelta(minutes=ended_minutes_ago)).isoformat()
    started_at = NOW - timedelta(minutes=(ended_minutes_ago or 0) + 30)
    raw = {
        "id": call_id,
        "status": status,
        "people": ["darknyte", "k007"],
        "startedAt": started_at.isoformat(),
        "endedAt": ended_at,
        "notesError": "",
        "notePath": "",
        "extraFieldFromGo": 7,
    }
    (call_dir / "call.json").write_text(json.dumps(raw))
    return call_dir


def test_get_call_reads_go_nanosecond_times(tmp_path: Path) -> None:
    call_dir = tmp_path / "2026-10-12_1604"
    call_dir.mkdir()
    raw = {
        "id": "2026-10-12_1604",
        "status": "complete",
        "people": ["darknyte"],
        "startedAt": "2026-10-12T16:04:43.481843123+02:00",
        "endedAt": None,
        "notesError": "",
        "notePath": "",
    }
    (call_dir / "call.json").write_text(json.dumps(raw))
    call = get_call(call_dir)
    assert call.people == ("darknyte",)
    assert call.ended_at is None
    assert call.started_at.utcoffset() == timedelta(hours=2)


def test_save_status_keeps_other_fields_and_leaves_no_temp_file(tmp_path: Path) -> None:
    call_dir = save_call_file(tmp_path, "2026-10-23_1100", "complete", 5)
    save_status(call_dir, STATUS_NOTES_RUNNING)
    raw = json.loads((call_dir / "call.json").read_text())
    assert raw["status"] == STATUS_NOTES_RUNNING
    assert raw["extraFieldFromGo"] == 7
    assert raw["people"] == ["darknyte", "k007"]
    assert [path.name for path in call_dir.iterdir()] == ["call.json"]


def test_next_complete_call_waits_for_late_chunks_and_picks_oldest(tmp_path: Path) -> None:
    save_call_file(tmp_path, "2026-10-23_1101", "complete", 1)  # inside the 2 minute window
    save_call_file(tmp_path, "2026-10-23_1000", "complete", 90)
    save_call_file(tmp_path, "2026-10-23_1030", "complete", 60)
    save_call_file(tmp_path, "2026-10-23_0900", "notes-done", 200)
    save_call_file(tmp_path, "2026-10-23_1130", "recording", None)
    (tmp_path / "2026-10-23_0800").mkdir()
    (tmp_path / "2026-10-23_0800" / "call.json").write_text("{broken")
    next_call = get_next_complete_call(tmp_path, NOW)
    assert next_call is not None
    assert next_call.id == "2026-10-23_1000"


def test_next_complete_call_is_none_when_nothing_is_ready(tmp_path: Path) -> None:
    save_call_file(tmp_path, "2026-10-23_1101", "complete", 1)
    assert get_next_complete_call(tmp_path, NOW) is None
