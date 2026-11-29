import json
import subprocess
from datetime import datetime, timezone
from pathlib import Path

import pytest

from notes.callfile import Call
from notes.media import build_call_media, get_gapless_count

CALL_START_MS = 1_792_735_000_000
CHUNK_BYTES = 4000


@pytest.fixture(scope="module")
def spoken_webm(tmp_path_factory: pytest.TempPathFactory) -> Path:
    """About 2 s of known speech as Opus in WebM, the format browsers upload."""
    folder = tmp_path_factory.mktemp("speech")
    aiff_path = folder / "speech.aiff"
    webm_path = folder / "speech.webm"
    subprocess.run(["say", "-o", str(aiff_path), "the blue whale is the largest animal"], check=True)
    subprocess.run(
        ["ffmpeg", "-loglevel", "error", "-y", "-i", str(aiff_path), "-c:a", "libopus", str(webm_path)],
        check=True,
    )
    return webm_path


def save_segment(call_dir: Path, person: str, kind: str, started_at_ms: int, webm_path: Path) -> Path:
    """Splits a WebM into byte chunks, the way a recorder hands them over."""
    segment_dir = call_dir / person / kind / str(started_at_ms)
    segment_dir.mkdir(parents=True)
    start = {"startedAtMs": started_at_ms, "mimeType": f"{'audio' if kind == 'audio' else 'video'}/webm"}
    (segment_dir / "start.json").write_text(json.dumps(start))
    contents = webm_path.read_bytes()
    for index in range(0, len(contents), CHUNK_BYTES):
        chunk_number = index // CHUNK_BYTES + 1
        (segment_dir / f"{chunk_number:05d}.webm").write_bytes(contents[index : index + CHUNK_BYTES])
    return segment_dir


def get_call(call_id: str) -> Call:
    started_at = datetime.fromtimestamp(CALL_START_MS / 1000, tz=timezone.utc)
    return Call(call_id, "complete", ("darknyte", "k007"), started_at, None, "", "")


def get_duration_seconds(media_path: Path) -> float:
    result = subprocess.run(
        ["ffprobe", "-v", "error", "-show_entries", "format=duration", "-of", "csv=p=0", str(media_path)],
        capture_output=True,
        text=True,
        check=True,
    )
    return float(result.stdout.strip())


def test_gapless_count() -> None:
    assert get_gapless_count([1, 2, 3]) == 3
    assert get_gapless_count([1, 2, 4, 5]) == 2
    assert get_gapless_count([2, 3]) == 0
    assert get_gapless_count([]) == 0


def test_chunks_join_back_into_the_same_file(tmp_path: Path, spoken_webm: Path) -> None:
    save_segment(tmp_path, "darknyte", "audio", CALL_START_MS, spoken_webm)
    segments = build_call_media(tmp_path, get_call("2026-10-23_0809"))
    assert len(segments) == 1
    assert segments[0].joined_path.read_bytes() == spoken_webm.read_bytes()
    assert (tmp_path / "out" / "darknyte.m4a").exists()


def test_a_segment_10_seconds_in_lands_10_seconds_in(tmp_path: Path, spoken_webm: Path) -> None:
    clip_seconds = get_duration_seconds(spoken_webm)
    save_segment(tmp_path, "k007", "audio", CALL_START_MS + 10_000, spoken_webm)
    build_call_media(tmp_path, get_call("2026-10-23_0809"))
    person_seconds = get_duration_seconds(tmp_path / "out" / "k007.m4a")
    assert person_seconds == pytest.approx(10 + clip_seconds, abs=0.2)


def test_a_gap_stops_the_join(tmp_path: Path, spoken_webm: Path) -> None:
    segment_dir = save_segment(tmp_path, "darknyte", "audio", CALL_START_MS, spoken_webm)
    (segment_dir / "00003.webm").unlink()
    segments = build_call_media(tmp_path, get_call("2026-10-23_0809"))
    assert segments[0].total_chunks == 2


def test_screen_is_copied_under_a_downloadable_name(tmp_path: Path, spoken_webm: Path) -> None:
    save_segment(tmp_path, "k007", "screen", CALL_START_MS + 5000, spoken_webm)
    build_call_media(tmp_path, get_call("2026-10-23_0809"))
    assert (tmp_path / "out" / f"screen-k007-{CALL_START_MS + 5000}.webm").exists()
    assert not (tmp_path / "out" / "k007.m4a").exists()


def test_segment_without_start_file_is_skipped(tmp_path: Path, spoken_webm: Path) -> None:
    segment_dir = save_segment(tmp_path, "darknyte", "audio", CALL_START_MS, spoken_webm)
    (segment_dir / "start.json").unlink()
    assert build_call_media(tmp_path, get_call("2026-10-23_0809")) == []
