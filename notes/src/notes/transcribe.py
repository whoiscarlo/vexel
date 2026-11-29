"""Speech to text with the local Whisper model, one person at a time.

Each person is transcribed from their own recording, so every line already
knows who said it. Timestamps are shifted from "seconds into this recording"
to "seconds into the call", so both people's lines can be merged by time.
"""

import logging
from dataclasses import dataclass
from pathlib import Path

import mlx_whisper

from notes.config import WHISPER_MODEL
from notes.media import Segment, convert_audio

logger = logging.getLogger(__name__)

# A Whisper segment Whisper itself thinks is this likely to be silence, and
# that it was also unsure of, is dropped. Silence otherwise comes back as
# made-up phrases like "Thank you." (a known Whisper habit).
NO_SPEECH_LIMIT = 0.6
LOW_CONFIDENCE_LIMIT = -1.0


@dataclass(frozen=True)
class Line:
    person: str
    start_seconds: float
    end_seconds: float
    text: str


def get_person_lines(segments: list[Segment], call_start_ms: int) -> list[Line]:
    """Every spoken line from these audio segments, in time order."""
    lines: list[Line] = []
    for segment in segments:
        wav_path = segment.joined_path.with_suffix(".wav")
        convert_audio(segment.joined_path, wav_path)
        lines += get_segment_lines(segment, wav_path, call_start_ms)
    return sorted(lines, key=get_line_start)


def get_segment_lines(segment: Segment, wav_path: Path, call_start_ms: int) -> list[Line]:
    whisper_segments = get_whisper_segments(wav_path)
    offset_seconds = (segment.started_at_ms - call_start_ms) / 1000
    lines: list[Line] = []
    for whisper_segment in whisper_segments:
        line = get_line(segment.person, whisper_segment, offset_seconds)
        if line is not None:
            lines.append(line)
    logger.info("%s: %d lines from %d Whisper segments", segment.joined_path.name, len(lines), len(whisper_segments))
    return lines


def get_whisper_segments(wav_path: Path) -> list[dict]:
    """Whisper's segments: start, end, text, and how sure it was.

    condition_on_previous_text=False stops one misheard line from repeating
    itself through the rest of the recording.
    """
    result = mlx_whisper.transcribe(
        str(wav_path),
        path_or_hf_repo=WHISPER_MODEL,
        language="en",
        condition_on_previous_text=False,
    )
    return result.get("segments", [])


def get_line(person: str, whisper_segment: dict, offset_seconds: float) -> Line | None:
    """One Line, or None for empty text and for likely silence."""
    text = whisper_segment["text"].strip()
    if text == "" or is_likely_silence(whisper_segment):
        return None
    return Line(
        person=person,
        start_seconds=offset_seconds + whisper_segment["start"],
        end_seconds=offset_seconds + whisper_segment["end"],
        text=text,
    )


def is_likely_silence(whisper_segment: dict) -> bool:
    is_no_speech = whisper_segment.get("no_speech_prob", 0.0) > NO_SPEECH_LIMIT
    is_unsure = whisper_segment.get("avg_logprob", 0.0) < LOW_CONFIDENCE_LIMIT
    return is_no_speech and is_unsure


def get_line_start(line: Line) -> float:
    return line.start_seconds
