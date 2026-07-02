# Multi-Subtitle

A cross-browser (Chrome MV3 + Firefox) extension that adds a **second, native
subtitle track** on top of the streaming platform's own subtitles — so you get
bilingual subtitles for language learning.

Like [NflxMultiSubs](https://github.com/dannvix/NflxMultiSubs), it uses the
platforms' **own subtitle tracks**. There is **no AI and no machine translation**:
the second language only appears when the title itself offers it natively.

## Supported platforms

| Platform | Status | How subtitles are captured |
|---|---|---|
| **Netflix** | ✅ Implemented | Hooks `JSON.parse`, reads the player manifest's `timedtexttracks` (WebVTT / DFXP). |
| **YouTube** | ✅ Verified live | Track list from the player response; cues are **player-driven**: timedtext URLs are POT-signed (any refetch gets an empty 200), so the hook briefly drives the player's own captions API to the wanted language and captures the json3 it downloads. Native tracks only — no `tlang` machine translation. |
| **Disney+ / Hotstar** | 🟡 Scaffolded | HLS master playlist → `EXT-X-MEDIA:TYPE=SUBTITLES` → stitched WebVTT segments. |
| **Max (HBO)** | 🟡 Scaffolded | Same HLS+WebVTT path as Disney+. |
| **Apple TV+** | 🟡 Scaffolded | Same HLS+WebVTT path. |
| **Crunchyroll** | 🟡 Scaffolded | Play-service `subtitles` map → ASS parser (also VTT/SRT). |
| **Amazon Prime Video** | 🟠 Experimental | Hooks the playback-resources API for DFXP/TTML descriptors. Shape needs live verification. |
| **Viki** | 🟠 Experimental | Playback API `subtitles` array (volunteer translations, many languages); low-completion tracks are skipped. |
| **Hulu** | 🟠 Experimental | Playlist API `transcripts_urls` per-language WebVTT sidecars. |
| **Paramount+** | 🟠 Experimental | Same HLS+WebVTT path as Disney+. |
| **Peacock** | 🟠 Experimental | Same HLS+WebVTT path. May use DASH on web — needs live verification. |

"Scaffolded / experimental" means the capture + parse code is in place following
each platform's known delivery format, but the DOM selectors and payload shapes
still need verification against the live sites. See `docs/platforms.md`.

## How it works

```
 MAIN world (page-hook.js)                ISOLATED world (content.ts)
 ┌───────────────────────┐  postMessage   ┌──────────────────────────────┐
 │ wrap JSON.parse/fetch │ ─────────────▶ │ PlatformAdapter.normalize()  │
 │ capture subtitle meta │                │  → pick secondary language   │
 └───────────────────────┘                │  → adapter.loadTrack()       │
                                          │  → SubtitleEngine renders    │
 background.ts  ◀── fetchText (CORS) ──── │     overlay synced to <video>│
 (<all_urls> host perm)                   └──────────────────────────────┘
```

- **`src/core/`** — platform-agnostic engine: subtitle parsers (`vtt`, `ttml`,
  `srt`), HLS handling, language matching, the render overlay, and the
  time-sync engine.
- **`src/platforms/`** — one `PlatformAdapter` per service + the MAIN-world hooks.
- **`entrypoints/`** — WXT entrypoints: `background`, `content`, `page-hook`
  (unlisted, injected into the page), and the `popup` UI.

## Develop

```bash
pnpm install
pnpm dev            # Chrome, live-reload
pnpm dev:firefox    # Firefox
pnpm compile        # type-check only
pnpm build          # production build  (pnpm build:firefox for Firefox)
pnpm zip            # packaged extension
```

Then load the unpacked extension from `.output/chrome-mv3` (or use the browser
window WXT opens automatically).

## Privacy

No accounts, no servers, no analytics. Subtitles are downloaded directly from the
platforms' own CDNs (via the background worker to avoid CORS) and rendered
locally. The `<all_urls>` host permission exists solely to fetch those subtitle
files; see the note in `wxt.config.ts`.
