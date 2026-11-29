# 01 Summary and note (NEXT)

## Open questions

None. The summary's contents and keeping the chunks were decided on
2026-10-09 (see the overview).

## What you can do now

Nothing new yet: after this step, a merged transcript can be turned into a
finished Obsidian note by hand. The worker loop (step 5) runs it automatically.

## Files

`notes/src/notes/summarise.py`, `notes/src/notes/note.py`, plus
`notes/tests/test_note.py` and a `test_summarise.py` that fakes Ollama.

## summarise.py

```python
@dataclass(frozen=True)
class Todo:
    owner: str
    task: str

@dataclass(frozen=True)
class Summary:
    summary: str
    key_points: tuple[str, ...]
    decisions: tuple[str, ...]
    todos: tuple[Todo, ...]
    open_questions: tuple[str, ...]   # raised in the call, not answered

def get_transcript_text(lines: list[Line]) -> str
def get_parts(lines: list[Line]) -> list[list[Line]]      # about 20 minutes each
def ask_gemma(prompt: str) -> Summary
def get_summary(lines: list[Line]) -> Summary
```

- Call: `ollama.chat(model=config.GEMMA_MODEL, messages=..., format=<JSON schema>,
  options={"num_ctx": 16384, "temperature": 0.2})`. The JSON schema forces the
  summary and the lists, so the note never depends on parsing loose text.
  Default model `gemma4:12b`; `VEXEL_GEMMA_MODEL` overrides it.
- Prompt: who the two people are (display names from `VEXEL_PEOPLE`), that the
  transcript may have recognition mistakes, and to use only what was said.
  One line per turn: `[21:30:04] Name: text`.
- Long calls: each part summarised, then the part summaries summarised together.
- Parse Gemma's JSON into the dataclasses with checks; a missing field is an
  error that ends as `notes-failed`, never a half-empty note.

## note.py

```python
def get_note_markdown(call: Call, summary: Summary, lines: list[Line]) -> str
def save_note(call: Call, summary: Summary, lines: list[Line]) -> Path
```

```markdown
---
call: 2026-10-09_2130
people: [alex, sam]
length: 47 min
recordings: <VEXEL_CALLS_DIR>/2026-10-09_2130/out/
transcribed with: mlx-community/whisper-large-v3-turbo
summarised with: gemma4:12b
---
# Call 2026-10-09 21:30

## Summary
## Key points
## Decisions
## To-dos
- [ ] Sam: ...
## Open questions
## Transcript
**21:30:04 Alex:** ...

Transcribed on this Mac by Whisper large-v3-turbo, summarised by Gemma 4 12B. Nothing left the Mac.
```

- The two model lines come from `config.WHISPER_MODEL` and `config.GEMMA_MODEL`,
  so every note says which models wrote it, even after the model changes.
- To-dos are Obsidian checkboxes.
- Written to a temp file, then renamed, like `call.json`.

## Try it

After writing it, run steps 1 to 4 by hand on a copy of the real 16 minute call
and open the note in Obsidian: every heading present, the summary matches what
was said, the closing line names both models.
