import os

# The Whisper model is already downloaded. Without this, loading it asks
# huggingface.co for updates on every run; with it, nothing leaves the Mac.
os.environ.setdefault("HF_HUB_OFFLINE", "1")


def main() -> None:
    print("Hello from notes!")
