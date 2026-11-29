"""Turning uploaded chunks into playable files.

On disk (written by Go's chunks package):
    <call>/<person>/<kind>/<segmentId>/start.json   {"startedAtMs": ..., "mimeType": ...}
    <call>/<person>/<kind>/<segmentId>/00001.webm, 00002.webm, ...

One browser recording writes its WebM header only into chunk 1, so a segment's
chunks joined in order are one valid file. Joined files go in <call>/work/,
finished downloads in <call>/out/ under names Go's downloadNamePattern allows.
"""

import json
import logging
import re
import shutil
import subprocess
from dataclasses import dataclass
from pathlib import Path

from notes.callfile import Call

KINDS = ("audio", "screen")
START_FILE_NAME = "start.json"
CHUNK_NAME_PATTERN = re.compile(r"^(\d{5})\.webm$")
SEGMENT_ID_PATTERN = re.compile(r"^\d{13}$")

logger = logging.getLogger(__name__)


@dataclass(frozen=True)
class Segment:
    person: str
    kind: str
    segment_id: str
    started_at_ms: int
    joined_path: Path
    total_chunks: int


def get_work_dir(call_dir: Path) -> Path:
    return call_dir / "work"


def get_out_dir(call_dir: Path) -> Path:
    return call_dir / "out"


def build_call_media(call_dir: Path, call: Call) -> list[Segment]:
    """Joins every segment, then writes out/<person>.m4a and out/screen-<person>-<id>.webm."""
    segments = get_segments(call_dir)
    out_dir = get_out_dir(call_dir)
    out_dir.mkdir(exist_ok=True)
    call_start_ms = get_call_start_ms(call)
    for person in get_people(segments):
        audio_segments = get_person_segments(segments, person, "audio")
        if audio_segments:
            build_person_audio(audio_segments, call_start_ms, out_dir / f"{person}.m4a")
    for screen_segment in get_kind_segments(segments, "screen"):
        save_screen_copy(screen_segment, out_dir)
    return segments


def get_call_start_ms(call: Call) -> int:
    return round(call.started_at.timestamp() * 1000)


def get_segments(call_dir: Path) -> list[Segment]:
    """Every segment with at least one chunk, joined into work/, in start order."""
    work_dir = get_work_dir(call_dir)
    work_dir.mkdir(exist_ok=True)
    segments: list[Segment] = []
    for segment_dir in get_segment_dirs(call_dir):
        segment = get_joined_segment(segment_dir, work_dir)
        if segment is not None:
            segments.append(segment)
    return sorted(segments, key=get_segment_start)


def get_segment_start(segment: Segment) -> int:
    return segment.started_at_ms


def get_segment_dirs(call_dir: Path) -> list[Path]:
    """<person>/<kind>/<segmentId> folders. Names are checked, never trusted."""
    segment_dirs: list[Path] = []
    for person_dir in sorted(call_dir.iterdir()):
        if not person_dir.is_dir() or person_dir.name in ("out", "work") or person_dir.name.startswith("."):
            continue
        for kind in KINDS:
            kind_dir = person_dir / kind
            if not kind_dir.is_dir():
                continue
            for segment_dir in sorted(kind_dir.iterdir()):
                if segment_dir.is_dir() and SEGMENT_ID_PATTERN.match(segment_dir.name):
                    segment_dirs.append(segment_dir)
    return segment_dirs


def get_joined_segment(segment_dir: Path, work_dir: Path) -> Segment | None:
    """Joins one segment's chunks. None when it has no start.json or no chunk 1."""
    kind = segment_dir.parent.name
    person = segment_dir.parent.parent.name
    segment_id = segment_dir.name
    start_path = segment_dir / START_FILE_NAME
    if not start_path.exists():
        logger.warning("segment %s has no %s, skipped", segment_dir, START_FILE_NAME)
        return None
    started_at_ms = get_started_at_ms(start_path)
    joined_path = work_dir / f"{person}-{kind}-{segment_id}.webm"
    total_chunks = join_chunks(segment_dir, joined_path)
    if total_chunks == 0:
        logger.warning("segment %s has no chunk 1, skipped", segment_dir)
        return None
    return Segment(person, kind, segment_id, started_at_ms, joined_path, total_chunks)


def get_started_at_ms(start_path: Path) -> int:
    with open(start_path, encoding="utf-8") as start_file:
        start = json.load(start_file)
    return int(start["startedAtMs"])


def join_chunks(segment_dir: Path, joined_path: Path) -> int:
    """Appends 00001.webm, 00002.webm, ... into joined_path and returns how many.

    Stops at the first missing number: a later chunk can't play without the
    ones before it, so everything after a gap is left out (and logged).
    """
    chunk_numbers = get_chunk_numbers(segment_dir)
    total_joined = get_gapless_count(chunk_numbers)
    if total_joined < len(chunk_numbers):
        logger.warning(
            "%s: chunk %d is missing, %d later chunks left out",
            segment_dir,
            total_joined + 1,
            len(chunk_numbers) - total_joined,
        )
    if total_joined == 0:
        return 0
    with open(joined_path, "wb") as joined_file:
        for chunk_number in range(1, total_joined + 1):
            chunk_path = segment_dir / f"{chunk_number:05d}.webm"
            with open(chunk_path, "rb") as chunk_file:
                shutil.copyfileobj(chunk_file, joined_file)
    return total_joined


def get_chunk_numbers(segment_dir: Path) -> list[int]:
    chunk_numbers: list[int] = []
    for chunk_path in segment_dir.iterdir():
        match = CHUNK_NAME_PATTERN.match(chunk_path.name)
        if match:
            chunk_numbers.append(int(match.group(1)))
    return sorted(chunk_numbers)


def get_gapless_count(chunk_numbers: list[int]) -> int:
    """How many chunks run 1, 2, 3, ... with no gap."""
    total_gapless = 0
    for expected_number, chunk_number in enumerate(chunk_numbers, start=1):
        if chunk_number != expected_number:
            break
        total_gapless = expected_number
    return total_gapless


def convert_audio(joined_path: Path, audio_path: Path) -> None:
    """A 16 kHz mono WAV, the shape Whisper wants."""
    run_ffmpeg(["-i", str(joined_path), "-ac", "1", "-ar", "16000", str(audio_path)])


def build_person_audio(segments: list[Segment], call_start_ms: int, out_path: Path) -> None:
    """One file per person, each segment placed at its start time, silence between."""
    inputs: list[str] = []
    for segment in segments:
        inputs += ["-i", str(segment.joined_path)]
    filter_graph = get_placement_filter(segments, call_start_ms)
    run_ffmpeg([*inputs, "-filter_complex", filter_graph, "-map", "[mixed]", "-c:a", "aac", "-b:a", "96k", str(out_path)])


def get_placement_filter(segments: list[Segment], call_start_ms: int) -> str:
    """ffmpeg filter: delay each input by its offset from the call start, then mix.

    normalize=0 keeps each segment at full volume; segments of one person
    don't overlap, so nothing gets louder from the mixing.
    """
    delayed_labels: list[str] = []
    filters: list[str] = []
    for index, segment in enumerate(segments):
        offset_ms = max(0, segment.started_at_ms - call_start_ms)
        label = f"[delayed{index}]"
        filters.append(f"[{index}:a]adelay={offset_ms}:all=1{label}")
        delayed_labels.append(label)
    mix = f"{''.join(delayed_labels)}amix=inputs={len(segments)}:normalize=0:duration=longest[mixed]"
    return ";".join([*filters, mix])


def save_screen_copy(segment: Segment, out_dir: Path) -> None:
    """Screen recordings go to out/ as they are: screen-<person>-<segmentId>.webm."""
    screen_path = out_dir / f"screen-{segment.person}-{segment.segment_id}.webm"
    shutil.copyfile(segment.joined_path, screen_path)


def get_people(segments: list[Segment]) -> list[str]:
    return sorted({segment.person for segment in segments})


def get_person_segments(segments: list[Segment], person: str, kind: str) -> list[Segment]:
    return [segment for segment in segments if segment.person == person and segment.kind == kind]


def get_kind_segments(segments: list[Segment], kind: str) -> list[Segment]:
    return [segment for segment in segments if segment.kind == kind]


def run_ffmpeg(arguments: list[str]) -> None:
    """Runs ffmpeg, overwriting the output. A failure raises with ffmpeg's last lines."""
    command = ["ffmpeg", "-hide_banner", "-loglevel", "error", "-y", *arguments]
    result = subprocess.run(command, capture_output=True, text=True, check=False)
    if result.returncode != 0:
        last_lines = "\n".join(result.stderr.strip().splitlines()[-5:])
        raise RuntimeError(f"ffmpeg failed ({result.returncode}): {last_lines}")
