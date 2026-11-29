# Channels: overview

**Status: 📝 planned 2026-10-12, no code. 3 open questions.**

Places for the two people to keep links, images and text, like Discord
channels. Unlike calls, this lives on Cloudflare, not the Mac, so it works when
the Mac is off. Only what is posted here goes to Cloudflare; recordings and
notes never do.

## Open questions

### 1. The address

- [ ] **A free `workers.dev` address** (`vexel-channels.<account>.workers.dev`).
  *Recommended:* nothing to buy, and Cloudflare Access can guard it.
- [ ] A domain already on Cloudflare, like `channels.<domain>`.

### 2. How Claude gets permission to set up Cloudflare

- [ ] **The owner runs `npx wrangler login` once.** *Recommended:* a browser
  opens, click Allow; no token is copied into a file or a chat.
- [ ] A new API token with Workers, D1, R2 and Access edit rights, kept in
  `channels/.dev.vars` (gitignored). Never reuse an old token that was ever
  shown in a chat.

### 3. How new posts show up

- [ ] **The open channel checks every 10 seconds.** *Recommended:* one small
  request, no extra Cloudflare parts.
- [ ] Instantly, through a Durable Object. More code, billed separately.

## Decided (2026-10-12)

| Question | Answer |
|---|---|
| Where | A Cloudflare Worker for page and API, D1 for posts, R2 (`vexel` bucket, under `channels/`) for images |
| Login | Two locks: Cloudflare Access (emailed code) outside, Vexel name and passphrase inside |
| Who writes it | Claude |
| Version 1 | Several channels, text and image posts, edit and delete your own posts, search |
| Not in version 1 | Link preview cards, files other than images, reactions, replies |

## Steps

| # | Step | Files | Who | Status |
|---|---|---|---|---|
| 1 | Give wrangler permission (question 2) | none | owner, 1 min | ⬜ |
| 2 | Cloudflare Access in front of the address: the two emails | Zero Trust dashboard | owner, 5 min | ⬜ |
| 3 | Project, D1 database and tables | `wrangler.jsonc`, `migrations/0001_channels.sql`, `package.json` | Claude | ⬜ |
| 4 | Who is asking: Access check, then name and passphrase | `src/access.ts`, `src/session.ts`, `src/login.ts` | Claude | ⬜ |
| 5 | Channels, posts, images | `src/channels.ts`, `src/posts.ts`, `src/images.ts`, `src/worker.ts` | Claude | ⬜ |
| 6 | Search | `src/search.ts` | Claude | ⬜ |
| 7 | The page | `channels/web/` | Claude | ⬜ |
| 8 | Tests | `channels/test/` | Claude | ⬜ |
| 9 | Review | | Claude | ⬜ |
| 10 | Deploy, and a "Channels" link on the Vexel home page | `channels/`, `web/src/pages/home/HomePage.tsx` | Claude | ⬜ |

Steps 3 to 8: about 3 hours. The owner's part: steps 1 and 2, about 6 minutes,
plus the 3 questions.

## What you can do now

Nothing yet: no code exists. Answering the 3 questions unblocks steps 1 to 3.

## The two locks

1. **Cloudflare Access** asks for an email and sends a code; only the two
   emails are allowed. The Worker also checks Access's signed header
   (`Cf-Access-Jwt-Assertion`) on every request.
2. **Name and passphrase**, the same names as Vexel. The passphrase is a
   Cloudflare secret (`npx wrangler secret put CHANNELS_PASSPHRASE`). 5 wrong
   tries lock a name for 15 minutes. A right login sets a signed cookie
   (Secure, HttpOnly, SameSite Strict) for 30 days.

## Tables (D1)

```sql
channels (id INTEGER PRIMARY KEY, name TEXT NOT NULL UNIQUE,  -- a-z 0-9 -, 1 to 40
          created_by TEXT NOT NULL, created_at INTEGER NOT NULL)
posts (id INTEGER PRIMARY KEY, channel_id INTEGER NOT NULL REFERENCES channels(id),
       person TEXT NOT NULL, text TEXT NOT NULL DEFAULT '',   -- up to 4000 chars
       image_key TEXT, image_type TEXT, image_name TEXT,
       created_at INTEGER NOT NULL, edited_at INTEGER)
posts_search   -- FTS5 over posts.text and posts.image_name, kept in step by 3 triggers
failed_logins (person TEXT PRIMARY KEY, total_failed INTEGER NOT NULL, locked_until INTEGER)
```

A post has text, an image, or both; never empty.

## Routes (all under `/api`; both locks except `login`)

| Route | Does |
|---|---|
| `POST /login`, `POST /logout`, `GET /me` | the session |
| `GET /channels`, `POST /channels` | list (with newest post time), create (409 if the name exists) |
| `GET /channels/{id}/posts?before=` / `?after=` | 50 newest first, paging back / the 10 s check |
| `POST /channels/{id}/posts` | form data: `text`, optional `image` |
| `PATCH /posts/{id}`, `DELETE /posts/{id}` | own posts only (403 otherwise); delete removes the R2 image |
| `GET /images/{key}` | the image with its saved type |
| `GET /search?q=` | up to 50 matches across channels |

Errors as `{"error": "..."}`, like the Vexel server.

## Rules

- Images: PNG, JPEG, GIF, WebP only, up to 20 MB, checked by their first bytes.
  SVG refused (it can carry a script).
- Text shown with `textContent`, never as HTML. `http`/`https` links become
  `<a rel="noopener noreferrer" target="_blank">`.
- Edit is text only. Delete has no undo.
- Image keys are `channels/{random id}`, never the uploaded name.

## Tests

Vitest in Cloudflare's Worker runner (`@cloudflare/vitest-pool-workers`) with a
local D1 and R2; Playwright against `wrangler dev` with two browsers. Goal: 80%
of Worker lines.

## Cost

Free for two people: Workers 100,000 requests a day (the 10 s check is about
8,640 a day per open tab), D1 5 GB, R2 10 GB, Access up to 50 people.
