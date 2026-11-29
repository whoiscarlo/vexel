"""Merging both people's lines into one "who said what" transcript."""

import json
from dataclasses import asdict, replace
from pathlib import Path

from notes.callfile import save_file_safely
from notes.transcribe import Line, get_line_start

SAME_SPEAKER_GAP_SECONDS = 2.0


def get_merged_lines(lines_by_person: list[list[Line]]) -> list[Line]:
    """All lines in time order, with one person's close-together lines joined."""
    all_lines = [line for person_lines in lines_by_person for line in person_lines]
    sorted_lines = sorted(all_lines, key=get_line_start)
    return join_same_speaker(sorted_lines)


def join_same_speaker(lines: list[Line], max_gap_seconds: float = SAME_SPEAKER_GAP_SECONDS) -> list[Line]:
    """Joins a line onto the one before when it's the same person less than max_gap_seconds later.

    Whisper cuts speech into short pieces; joined, one turn reads as one line.
    """
    joined_lines: list[Line] = []
    for line in lines:
        previous = joined_lines[-1] if joined_lines else None
        if previous is not None and is_same_turn(previous, line, max_gap_seconds):
            joined_lines[-1] = get_joined_line(previous, line)
        else:
            joined_lines.append(line)
    return joined_lines


def is_same_turn(previous: Line, line: Line, max_gap_seconds: float) -> bool:
    is_same_person = previous.person == line.person
    gap_seconds = line.start_seconds - previous.end_seconds
    return is_same_person and gap_seconds < max_gap_seconds


def get_joined_line(previous: Line, line: Line) -> Line:
    end_seconds = max(previous.end_seconds, line.end_seconds)
    return replace(previous, end_seconds=end_seconds, text=f"{previous.text} {line.text}")


def save_transcript(lines: list[Line], transcript_path: Path) -> None:
    """out/transcript.json: a list of {person, startSeconds, endSeconds, text}."""
    rows = [get_transcript_row(line) for line in lines]
    contents = json.dumps(rows, indent=2, ensure_ascii=False) + "\n"
    save_file_safely(transcript_path, contents)


def get_transcript_row(line: Line) -> dict:
    row = asdict(line)
    return {
        "person": row["person"],
        "startSeconds": round(row["start_seconds"], 2),
        "endSeconds": round(row["end_seconds"], 2),
        "text": row["text"],
    }
