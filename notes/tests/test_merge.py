import json
from pathlib import Path

from notes.merge import get_merged_lines, join_same_speaker, save_transcript
from notes.transcribe import Line


def test_two_people_interleave_in_time_order() -> None:
    darknyte_lines = [Line("darknyte", 0.0, 2.0, "hi"), Line("darknyte", 10.0, 12.0, "sure")]
    k007_lines = [Line("k007", 5.0, 7.0, "hey, got a minute?")]
    merged = get_merged_lines([darknyte_lines, k007_lines])
    assert [line.text for line in merged] == ["hi", "hey, got a minute?", "sure"]


def test_same_speaker_close_together_is_one_line() -> None:
    lines = [
        Line("k007", 0.0, 2.0, "so the plan"),
        Line("k007", 3.5, 5.0, "is to ship friday"),
        Line("k007", 9.0, 10.0, "anyway"),
    ]
    joined = join_same_speaker(lines)
    assert [line.text for line in joined] == ["so the plan is to ship friday", "anyway"]
    assert joined[0].end_seconds == 5.0


def test_other_person_between_keeps_lines_apart() -> None:
    lines = [Line("k007", 0.0, 2.0, "one"), Line("darknyte", 2.5, 3.0, "yes"), Line("k007", 3.2, 4.0, "two")]
    assert len(join_same_speaker(lines)) == 3


def test_transcript_json_shape(tmp_path: Path) -> None:
    transcript_path = tmp_path / "transcript.json"
    save_transcript([Line("k007", 1.234, 2.5, "hello")], transcript_path)
    rows = json.loads(transcript_path.read_text())
    assert rows == [{"person": "k007", "startSeconds": 1.23, "endSeconds": 2.5, "text": "hello"}]
