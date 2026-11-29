"""Settings for the notes worker, read once from VEXEL_ environment values.

scripts/notes.sh loads .env before starting, so these are the same values the
Go server sees.
"""

import os
from pathlib import Path

WHISPER_MODEL = "mlx-community/whisper-large-v3-turbo"
POLL_SECONDS = 10
# The Go server accepts chunks for 2 minutes after a call ends, so the worker
# waits that long before joining them.
LATE_CHUNK_SECONDS = 120
PART_MINUTES = 20


def get_path_setting(name: str, default: str) -> Path:
    value = os.environ.get(name, "").strip() or default
    return Path(value).expanduser()


def get_display_names(people: str) -> dict[str, str]:
    """Turns "darknyte:Darknyte,k007:K007" into {"darknyte": "Darknyte", "k007": "K007"}."""
    display_names: dict[str, str] = {}
    for entry in people.split(","):
        person, _, display_name = entry.strip().partition(":")
        if person == "":
            continue
        display_names[person] = display_name or person
    return display_names


CALLS_DIR = get_path_setting("VEXEL_CALLS_DIR", "~/Calls")
VAULT_CALLS_DIR = get_path_setting("VEXEL_VAULT_CALLS_DIR", "~/code/APPS/vault/Calls")
GEMMA_MODEL = os.environ.get("VEXEL_GEMMA_MODEL", "").strip() or "gemma4:12b"
DISPLAY_NAMES = get_display_names(os.environ.get("VEXEL_PEOPLE", ""))


def get_display_name(person: str) -> str:
    return DISPLAY_NAMES.get(person, person)
