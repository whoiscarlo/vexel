import subprocess
from pathlib import Path

import pytest

from notes.media import Segment
from notes.transcribe import get_person_lines

CALL_START_MS = 1_792_735_000_000


@pytest.fixture(scope="module")
def spoken_webm(tmp_path_factory: pytest.TempPathFactory) -> Path:
    folder = tmp_path_factory.mktemp("speech")
    aiff_path = folder / "speech.aiff"
    webm_path = folder / "speech.webm"
    subprocess.run(["say", "-o", str(aiff_path), "The blue whale is the largest animal on Earth."], check=True)
    subprocess.run(
        ["ffmpeg", "-loglevel", "error", "-y", "-i", str(aiff_path), "-c:a", "libopus", str(webm_path)],
        check=True,
    )
    return webm_path


@pytest.mark.slow
def test_known_speech_comes_back_shifted_to_call_time(spoken_webm: Path) -> None:
    segment = Segment("k007", "audio", str(CALL_START_MS + 30_000), CALL_START_MS + 30_000, spoken_webm, 1)
    lines = get_person_lines([segment], CALL_START_MS)
    spoken_text = " ".join(line.text for line in lines).lower()
    assert "blue whale" in spoken_text
    assert lines[0].person == "k007"
    assert 30.0 <= lines[0].start_seconds < 31.0
