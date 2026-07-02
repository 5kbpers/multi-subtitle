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
          if (this.responseType === '' || this.responseType === 'text') {
            cb(url, JSON.parse(this.responseText));
          } else if (this.responseType === 'json') {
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
 * YouTube. Caption tracks live in the player response:
 * `captions.playerCaptionsTracklistRenderer.captionTracks`. The first page load
 * inlines it as `window.ytInitialPlayerResponse` (poll briefly for it); SPA
 * navigations fetch `/youtubei/v1/player`. Only native tracks are used — the
 * `tlang` translation feature is machine translation and out of scope.
 */
function hookYoutube(): void {
  const posted = new Set<string>();
  const tryPost = (pr: unknown): void => {
    const r = pr as {
      videoDetails?: { videoId?: unknown };
      captions?: { playerCaptionsTracklistRenderer?: { captionTracks?: unknown[] } };
    };
    const renderer = r?.captions?.playerCaptionsTracklistRenderer;
    const vid = r?.videoDetails?.videoId;
    if (vid != null && Array.isArray(renderer?.captionTracks) && !posted.has(String(vid))) {
      posted.add(String(vid));
      post('youtube', String(vid), renderer);
    }
  };

  let tries = 0;
  const timer = setInterval(() => {
    tryPost((window as { ytInitialPlayerResponse?: unknown }).ytInitialPlayerResponse);
    if (++tries >= 20) clearInterval(timer);
  }, 500);
  sniffJson(/\/youtubei\/v1\/player/, (_url, j) => tryPost(j));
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
