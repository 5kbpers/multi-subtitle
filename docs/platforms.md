# Platform integration notes

Each platform needs (a) a MAIN-world hook that captures subtitle metadata and
(b) an adapter that normalizes it and knows the player DOM. This file tracks
what's verified vs. what still needs live inspection.

## Netflix — ✅ implemented

- **Capture:** wrap `JSON.parse`; the player manifest is an object with
  `result.movieId` + `result.timedtexttracks` (an array).
- **Track fields:** `language`, `languageDescription`, `isForcedNarrative`,
  `isNoneTrack`, `rawTrackType` (`closedcaptions` = SDH), `new_track_id`,
  `ttDownloadables`.
- **Formats:** `webvtt-lssdh-ios8` (WebVTT, preferred), `dfxp-ls-sdh` (TTML),
  `nflx-cmisc` (bitmap images — not text, marked non-selectable).
- **Download URL:** `ttDownloadables[fmt].urls[].url` or `.downloadUrls{}`.
  Netflix's subtitle CDN is CORS-open, so direct fetch works.
- **Container:** `.watch-video--player-view`.

## Disney+ / Hotstar, Max, Apple TV+ — 🟡 HLS+WebVTT (shared code)

All three deliver subtitles as WebVTT renditions in an HLS master playlist. The
shared code lives in `src/core/hls.ts` and `src/platforms/hls-platform.ts`.

- **Capture:** wrap `fetch`; when a `.m3u8` response body starts with `#EXTM3U`
  and contains `#EXT-X-MEDIA:...TYPE=SUBTITLES`, forward `{ masterUrl, master }`.
- **Normalize:** parse `EXT-X-MEDIA` lines → `LANGUAGE`, `NAME`, `FORCED`, `URI`.
- **Load:** fetch the rendition media playlist → fetch each `.vtt` segment →
  concat (each segment's `X-TIMESTAMP-MAP` aligns it to the timeline).

**Still to verify on the live sites:**
- Exact player container selectors (the `containerSelectors` guesses per adapter).
- ~~Whether the master playlist is fetched via `fetch` vs. XHR~~ — both are
  hooked now. Still to check: whether it's reachable before the `<video>` is in
  the DOM.
- Title-id extraction (currently guessed from the URL path).
- Whether segment fetches need credentials/CORS handling beyond the background
  fetcher.

## Amazon Prime Video — 🟠 experimental

- **Capture:** wrap `fetch`; Prime requests subtitle descriptors from a
  playback-resources endpoint (`GetPlaybackResources` / `/playback/`). Assumed
  shape: `subtitleUrls: [{ url, languageCode, displayName, type }]` +
  `forcedNarratives`.
- **Format:** DFXP/TTML (SMPTE-TT) → `parseTtml`.
- **Needs live inspection:** the real endpoint name and JSON shape vary by
  storefront/region; confirm before trusting this adapter. Prime also sometimes
  renders subtitles into the DOM directly, which would allow a DOM-scrape
  fallback.

## YouTube — 🟡 scaffolded

- **Capture:** `window.ytInitialPlayerResponse` (polled briefly at startup) +
  fetch hook on `/youtubei/v1/player` for SPA navigations. Payload:
  `captions.playerCaptionsTracklistRenderer`.
- **Tracks:** `captionTracks[]` → `baseUrl`, `languageCode`, `name`, `kind`
  (`asr` = auto-generated, flagged like SDH so human tracks win), `vssId`.
- **Load:** `baseUrl` + `&fmt=vtt` → WebVTT. No `tlang` (machine translation —
  out of scope).
- **Container:** `#movie_player`. **Verify live:** baseUrl expiry behavior,
  whether `ytInitialPlayerResponse` polling wins the race on cold loads.

## Crunchyroll — 🟡 scaffolded

- **Capture:** fetch/XHR hook on the play service (`cr-play-service`,
  `/playback/`). Payload: `subtitles` — map keyed by locale (or array in older
  APIs) of `{ locale, url, format }`.
- **Format:** usually ASS → `parseAss` (override tags stripped, `\N` → newline).
- **Container:** player may live in an iframe (`allFrames: true` is on).
  **Verify live:** the play-service URL pattern and payload shape, iframe world.

## Viki — 🟠 experimental

- **Capture:** fetch/XHR hook on `api.viki.io` (videos/streams/playback).
  Payload: `subtitles[]` with per-API-version field aliases
  (`srclang|code|language`, `src|url`, `percentage`).
- Tracks under 50% completion are skipped; partial ones get a "(N%)" label.
- **Verify live:** endpoint + field names, whether subtitle URLs need auth.

## Hulu — 🟠 experimental

- **Capture:** fetch/XHR hook on `/v1/playlist`. Payload: `transcripts_urls`
  (`{ webvtt: { lang: url } }`, TTML fallback).
- **Verify live:** response shape, whether DRM playlist requests even go
  through the page's fetch/XHR.

## Paramount+ / Peacock — 🟠 experimental

Registered on the shared HLS+WebVTT path (`hookHls` + `createHlsAdapter`).
**Verify live:** both may serve DASH manifests on web instead of HLS — if so
they need a DASH (`.mpd`) hook and TTML segment handling.

## Adding a new platform

1. Add a hook branch in `src/platforms/hooks.ts` (or reuse `hookHls`).
2. Implement a `PlatformAdapter` (`normalize` + `loadTrack` + DOM getters).
3. Register it in `src/platforms/index.ts` and add hosts to `PLATFORM_HOSTS`
   in `wxt.config.ts`.
