/**
 * Runs in the page's MAIN world (injected by the content script). It intercepts
 * the network/JSON traffic that carries subtitle metadata and forwards a raw
 * capture to the content script via window.postMessage. It must be dependency-
 * free and self-contained — it is stringified/bundled separately from the
 * content script and shares no module state with it.
 */
import { HOOK_SOURCE, type RawCapture } from '../core/messaging';
import type { Platform } from '../core/types';

function post(platform: Platform, titleId: string, payload: unknown): void {
  const msg: RawCapture = { source: HOOK_SOURCE, platform, titleId, payload };
  window.postMessage(msg, '*');
}

/**
 * Netflix ships subtitle metadata inside the player manifest JSON. Every JSON
 * response flows through JSON.parse, so we wrap it and sniff for the manifest
 * shape ({ result: { movieId, timedtexttracks } }). This is the same technique
 * NflxMultiSubs uses and it survives Netflix's frequent API-path changes.
 */
function hookNetflix(): void {
  const orig = JSON.parse;
  JSON.parse = function (this: unknown, text: string, reviver?: (k: string, v: unknown) => unknown) {
    const obj = orig.call(this, text, reviver as never);
    try {
      const r = (obj as { result?: { movieId?: unknown; timedtexttracks?: unknown } })?.result;
      if (r && r.movieId != null && Array.isArray(r.timedtexttracks)) {
        post('netflix', String(r.movieId), r.timedtexttracks);
      }
    } catch {
      /* never break the page's own JSON.parse */
    }
    return obj;
  } as typeof JSON.parse;
}

/**
 * Disney+, Max and Apple TV+ deliver subtitles as WebVTT renditions inside an
 * HLS master playlist. We wrap fetch (and XHR) and, when a response body looks
 * like a master playlist containing SUBTITLES media, forward the full text so
 * the content script can parse renditions and stitch segments.
 */
function hookHls(platform: Platform): void {
  const looksLikeMaster = (t: string) =>
    t.startsWith('#EXTM3U') && /#EXT-X-MEDIA:[^\n]*TYPE=SUBTITLES/.test(t);

  const titleGuess = () => location.pathname.split('/').filter(Boolean).pop() ?? 'unknown';

  const isM3u8 = (url: string) => /\.m3u8(\?|$)/i.test(url);
  const absolute = (url: string) => {
    try {
      return new URL(url, location.href).href;
    } catch {
      return url;
    }
  };
  const maybePost = (url: string, text: string) => {
    if (looksLikeMaster(text)) post(platform, titleGuess(), { masterUrl: absolute(url), master: text });
  };

  const origFetch = window.fetch;
  window.fetch = async function (this: unknown, ...args: Parameters<typeof fetch>) {
    const res = await origFetch.apply(this, args as never);
    try {
      const url = typeof args[0] === 'string' ? args[0] : (args[0] as Request).url;
      if (isM3u8(url)) {
        const clone = res.clone();
        clone.text().then((t) => maybePost(url, t)).catch(() => {});
      }
    } catch {
      /* ignore */
    }
    return res;
  } as typeof fetch;

  // Some player cores load playlists via XHR instead of fetch — hook both.
  type XhrTagged = XMLHttpRequest & { __msUrl?: string };
  const origOpen = XMLHttpRequest.prototype.open;
  XMLHttpRequest.prototype.open = function (
    this: XhrTagged,
    ...args: Parameters<XMLHttpRequest['open']>
  ) {
    this.__msUrl = absolute(String(args[1]));
    return origOpen.apply(this, args as never);
  } as typeof XMLHttpRequest.prototype.open;
  const origSend = XMLHttpRequest.prototype.send;
  XMLHttpRequest.prototype.send = function (
    this: XhrTagged,
    ...args: Parameters<XMLHttpRequest['send']>
  ) {
    const url = this.__msUrl;
    if (url && isM3u8(url)) {
      this.addEventListener('load', () => {
        try {
          if (this.responseType === '' || this.responseType === 'text') {
            maybePost(url, this.responseText);
          } else if (this.responseType === 'arraybuffer' && this.response) {
            maybePost(url, new TextDecoder().decode(this.response as ArrayBuffer));
          }
        } catch {
          /* never break the page's own XHR */
        }
      });
    }
    return origSend.apply(this, args as never);
  };
}

/**
 * Prime Video fetches DFXP/TTML subtitle descriptors from its playback-resources
 * API. Placeholder: capture responses that reference subtitle URLs. Prime's
 * exact shape needs live inspection — see docs/platforms.md.
 */
function hookPrime(): void {
  const origFetch = window.fetch;
  window.fetch = async function (this: unknown, ...args: Parameters<typeof fetch>) {
    const res = await origFetch.apply(this, args as never);
    try {
      const url = typeof args[0] === 'string' ? args[0] : (args[0] as Request).url;
      if (/GetPlaybackResources|\/playback\//i.test(url)) {
        const clone = res.clone();
        clone.json().then((j) => {
          const subs = (j as { subtitleUrls?: unknown; forcedNarratives?: unknown })?.subtitleUrls;
          if (subs) {
            const titleId = new URLSearchParams(location.search).get('gti') ?? location.pathname;
            post('prime', titleId, j);
          }
        }).catch(() => {});
      }
    } catch {
      /* ignore */
    }
    return res;
  } as typeof fetch;
}

/**
 * Generic JSON sniffer: wrap fetch and XHR, call `cb` with the parsed body of
 * every JSON response whose URL matches `re`. Used by the platforms that ship
 * subtitle descriptors in player/playback API responses.
 */
function sniffJson(re: RegExp, cb: (url: string, json: unknown) => void): void {
  const absolute = (url: string) => {
    try {
      return new URL(url, location.href).href;
    } catch {
      return url;
    }
  };

  const origFetch = window.fetch;
  window.fetch = async function (this: unknown, ...args: Parameters<typeof fetch>) {
    const res = await origFetch.apply(this, args as never);
    try {
      const url = typeof args[0] === 'string' ? args[0] : (args[0] as Request).url;
      if (re.test(url)) {
        res.clone().json().then((j) => cb(absolute(url), j)).catch(() => {});
      }
    } catch {
      /* ignore */
    }
    return res;
  } as typeof fetch;

  type XhrTagged = XMLHttpRequest & { __msUrl?: string };
  const origOpen = XMLHttpRequest.prototype.open;
  XMLHttpRequest.prototype.open = function (
    this: XhrTagged,
    ...args: Parameters<XMLHttpRequest['open']>
  ) {
    this.__msUrl = absolute(String(args[1]));
    return origOpen.apply(this, args as never);
  } as typeof XMLHttpRequest.prototype.open;
  const origSend = XMLHttpRequest.prototype.send;
  XMLHttpRequest.prototype.send = function (
    this: XhrTagged,
    ...args: Parameters<XMLHttpRequest['send']>
  ) {
    const url = this.__msUrl;
    if (url && re.test(url)) {
      this.addEventListener('load', () => {
        try {
          // Note: an empty body (YouTube's POT enforcement intermittently
          // serves 200 with no content) fails JSON.parse and is skipped —
          // callers treat "no capture" as retryable.
          if (this.responseType === '' || this.responseType === 'text') {
            cb(url, JSON.parse(this.responseText));
          } else if (this.responseType === 'json' && this.response != null) {
            cb(url, this.response);
          }
        } catch {
          /* never break the page's own XHR */
        }
      });
    }
    return origSend.apply(this, args as never);
  };
}

/**
 * YouTube. Two jobs:
 *
 * 1. Track list — from the player response
 *    (`captions.playerCaptionsTracklistRenderer.captionTracks`): inlined as
 *    `window.ytInitialPlayerResponse` on first load (polled briefly), fetched
 *    from `/youtubei/v1/player` on SPA navigations. Only native tracks — the
 *    `tlang` translation feature is machine translation and out of scope.
 *
 * 2. Cue download — timedtext URLs are POT-signed one-shot tokens: refetching
 *    them from ANY other context (content script, background, even the page
 *    itself) returns an empty 200. So we never download. Instead, on a
 *    'fetchTrack' command from the content script we drive the player's own
 *    captions API (setOption) to the wanted language for a moment; the player
 *    fetches json3 timedtext with a fresh token, our fetch hook captures the
 *    response, and the previous CC state is restored.
 */
function hookYoutube(): void {
  const postedTitles = new Set<string>();
  const tryPost = (pr: unknown): void => {
    const r = pr as {
      videoDetails?: { videoId?: unknown };
      captions?: { playerCaptionsTracklistRenderer?: { captionTracks?: unknown[] } };
    };
    const renderer = r?.captions?.playerCaptionsTracklistRenderer;
    const vid = r?.videoDetails?.videoId;
    if (vid != null && Array.isArray(renderer?.captionTracks) && !postedTitles.has(String(vid))) {
      postedTitles.add(String(vid));
      post('youtube', String(vid), renderer);
    }
  };

  let tries = 0;
  const timer = setInterval(() => {
    tryPost((window as { ytInitialPlayerResponse?: unknown }).ytInitialPlayerResponse);
    if (++tries >= 20) clearInterval(timer);
  }, 500);

  // One sniffer for both the SPA player response and timedtext bodies.
  const ttCache = new Map<string, unknown>(); // "lang|kind" -> json3
  sniffJson(/\/youtubei\/v1\/player|\/api\/timedtext/, (url, j) => {
    if (/\/api\/timedtext/.test(url)) {
      try {
        const q = new URL(url).searchParams;
        const lang = q.get('lang');
        if (!lang || q.get('fmt') !== 'json3' || q.get('tlang')) return;
        const key = `${lang}|${q.get('kind') ?? ''}`;
        ttCache.set(key, j);
        post('youtube', q.get('v') ?? 'unknown', {
          timedtext: { lang, kind: q.get('kind') ?? '', json: j },
        });
      } catch {
        /* ignore */
      }
    } else {
      ttCache.clear(); // new video → old captures are stale
      tryPost(j);
    }
  });

  // Player driver: briefly switch the captions track so the player itself
  // downloads the wanted language, then restore what the user had.
  type YtPlayer = HTMLElement & {
    getOption?: (mod: string, opt: string) => unknown;
    setOption?: (mod: string, opt: string, value: unknown) => void;
  };
  const sleepMs = (ms: number) => new Promise<void>((r) => setTimeout(r, ms));
  const fetchViaPlayer = async (track: { languageCode: string; kind?: string }): Promise<void> => {
    const key = `${track.languageCode}|${track.kind ?? ''}`;
    const cached = ttCache.get(key);
    if (cached) {
      // Already captured once — repost for the new consumer.
      post('youtube', 'cached', {
        timedtext: { lang: track.languageCode, kind: track.kind ?? '', json: cached },
      });
      return;
    }

    // The command can arrive before the player API exists — wait for it.
    let p: YtPlayer | null = null;
    let btn: HTMLButtonElement | null = null;
    for (let i = 0; i < 40; i++) {
      p = document.getElementById('movie_player') as YtPlayer | null;
      btn = document.querySelector<HTMLButtonElement>('.ytp-subtitles-button');
      if (p?.setOption && p.getOption && btn) break;
      await sleepMs(250);
    }
    if (!p?.setOption || !p.getOption || !btn) return;

    const ccWasOn = btn.getAttribute('aria-pressed') === 'true';
    const prev = p.getOption('captions', 'track') as
      | { languageCode?: string; kind?: string }
      | undefined;
    if (!ccWasOn) btn.click(); // loads the captions module (fetches the default track)
    // The module initializes asynchronously — setOption is swallowed until the
    // track list is populated. Wait for it (also catches the default-track
    // capture, which may already satisfy the request).
    for (let i = 0; i < 20 && !ttCache.has(key); i++) {
      const list = p.getOption('captions', 'tracklist') as unknown[] | undefined;
      if (Array.isArray(list) && list.length) break;
      await sleepMs(250);
    }
    p.setOption('captions', 'track', {
      languageCode: track.languageCode,
      ...(track.kind ? { kind: track.kind } : {}),
    });
    // Wait until our fetch hook has captured the response. YouTube's POT
    // enforcement intermittently serves an empty 200 — in that case ask the
    // player to reload the track (it re-mints a fresh token) and wait again.
    for (let attempt = 0; attempt < 3 && !ttCache.has(key); attempt++) {
      for (let i = 0; i < 24 && !ttCache.has(key); i++) await sleepMs(250);
      if (!ttCache.has(key)) p.setOption('captions', 'reload', true);
    }
    if (prev?.languageCode) {
      p.setOption('captions', 'track', {
        languageCode: prev.languageCode,
        ...(prev.kind ? { kind: prev.kind } : {}),
      });
    }
    if (!ccWasOn) btn.click();
  };

  window.addEventListener('message', (ev: MessageEvent) => {
    if (ev.source !== window) return;
    const d = ev.data as { source?: string; platform?: string; cmd?: string; track?: { languageCode: string; kind?: string } };
    if (d?.source !== 'multi-subtitle/cmd' || d.platform !== 'youtube') return;
    if (d.cmd === 'fetchTrack' && d.track?.languageCode) void fetchViaPlayer(d.track);
  });
}

/**
 * Crunchyroll's play service returns `{ subtitles: { "en-US": { url, format }, … } }`
 * (older APIs use an array). Format is usually ASS.
 */
function hookCrunchyroll(): void {
  sniffJson(/cr-play-service|\/playback\/|\/play(\?|$)/i, (_url, j) => {
    if ((j as { subtitles?: unknown })?.subtitles) {
      const m = /\/watch\/([^/]+)/.exec(location.pathname);
      post('crunchyroll', m?.[1] ?? location.pathname, j);
    }
  });
}

/**
 * Viki: playback API responses on api.viki.io carry a `subtitles` array
 * (volunteer-translated, many languages). Shape needs live verification.
 */
function hookViki(): void {
  sniffJson(/api\.viki\.io\/[^"]*(videos|streams|playback)/i, (url, j) => {
    const o = j as { subtitles?: unknown; subtitle_completions?: unknown };
    if (o?.subtitles || o?.subtitle_completions) {
      const m = /(\d+v)/.exec(location.pathname);
      post('viki', m?.[1] ?? location.pathname, { ...(j as object), capturedFrom: url });
    }
  });
}

/**
 * Hulu's playlist API response includes `transcripts_urls` — per-language
 * WebVTT sidecar files.
 */
function hookHulu(): void {
  sniffJson(/\/v1\/playlist/i, (_url, j) => {
    const o = j as { transcripts_urls?: unknown; content_id?: unknown };
    if (o?.transcripts_urls) {
      post('hulu', String(o.content_id ?? location.pathname), j);
    }
  });
}

/** Install the hook(s) appropriate for the current host. */
export function installHooks(): void {
  const h = location.hostname;
  if (/netflix\.com$/.test(h)) hookNetflix();
  else if (/disneyplus\.com$|hotstar\.com$/.test(h)) hookHls('disney');
  else if (/max\.com$|hbomax\.com$/.test(h)) hookHls('max');
  else if (/tv\.apple\.com$/.test(h)) hookHls('appletv');
  else if (/primevideo\.com$|amazon\./.test(h)) hookPrime();
  else if (/youtube\.com$/.test(h)) hookYoutube();
  else if (/crunchyroll\.com$/.test(h)) hookCrunchyroll();
  else if (/viki\.com$/.test(h)) hookViki();
  else if (/hulu\.com$/.test(h)) hookHulu();
  else if (/paramountplus\.com$/.test(h)) hookHls('paramount');
  else if (/peacocktv\.com$/.test(h)) hookHls('peacock');
}
