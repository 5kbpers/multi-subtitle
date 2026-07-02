import type { PlatformAdapter } from './adapter';
import { nearestPlayerContainer } from './adapter';
import type { SubtitleCue, SubtitleTrack, TrackList } from '../core/types';
import { CMD_SOURCE, HOOK_SOURCE, type HookCommand, type RawCapture } from '../core/messaging';
import { parseJson3 } from '../core/parsers/json3';

/**
 * YouTube. The track LIST comes from the player response, but the cues can't
 * be downloaded by us at all: timedtext URLs carry one-shot POT tokens and any
 * refetch — content script, background, even the page itself — gets an empty
 * 200. loadTrack instead commands the MAIN-world hook to drive the player's
 * own captions API to the wanted language for a moment; the player downloads
 * json3 timedtext with a fresh token, the hook captures it, and we parse that.
 * ASR (auto-generated) tracks are flagged like SDH so human tracks win.
 */
interface YtName {
  simpleText?: string;
  runs?: Array<{ text?: string }>;
}
interface YtCaptionTrack {
  baseUrl?: string;
  languageCode?: string;
  name?: YtName;
  kind?: string; // 'asr' = auto-generated
  vssId?: string;
}
interface YtRenderer {
  captionTracks?: YtCaptionTrack[];
}
interface YtTimedtextCapture {
  timedtext?: { lang: string; kind: string; json: unknown };
}

const labelOf = (n?: YtName): string | undefined =>
  n?.simpleText ?? n?.runs?.map((r) => r.text ?? '').join('') ?? undefined;

/** track.id encodes what the player driver needs: "<lang>|<kind>". */
const trackKey = (languageCode: string, kind: string): string => `${languageCode}|${kind}`;

function requestTimedtext(languageCode: string, kind: string): Promise<SubtitleCue[]> {
  return new Promise((resolve, reject) => {
    // Generous: the hook may need to wait for the player API (~10s) and retry
    // empty POT-blocked responses (3 × 6s) before a capture lands.
    const timeout = setTimeout(() => {
      window.removeEventListener('message', onMessage);
      reject(new Error(`timed out waiting for YouTube timedtext ${languageCode}`));
    }, 35000);

    function onMessage(ev: MessageEvent): void {
      if (ev.source !== window) return;
      const d = ev.data as RawCapture;
      if (d?.source !== HOOK_SOURCE || d.platform !== 'youtube') return;
      const tt = (d.payload as YtTimedtextCapture)?.timedtext;
      if (!tt || tt.lang !== languageCode || (tt.kind ?? '') !== kind) return;
      clearTimeout(timeout);
      window.removeEventListener('message', onMessage);
      try {
        resolve(parseJson3(tt.json));
      } catch (err) {
        reject(err instanceof Error ? err : new Error(String(err)));
      }
    }

    window.addEventListener('message', onMessage);
    const cmd: HookCommand = {
      source: CMD_SOURCE,
      platform: 'youtube',
      cmd: 'fetchTrack',
      track: { languageCode, ...(kind ? { kind } : {}) },
    };
    window.postMessage(cmd, '*');
  });
}

export const youtubeAdapter: PlatformAdapter = {
  platform: 'youtube',

  matches: (host) => /(^|\.)youtube\.com$/.test(host),

  normalize(titleId, payload): TrackList | null {
    // Timedtext captures also flow through here — they're consumed by the
    // loadTrack listener, not the track-list pipeline.
    if ((payload as YtTimedtextCapture)?.timedtext) return null;
    const raw = (payload as YtRenderer)?.captionTracks;
    if (!Array.isArray(raw)) return null;
    const tracks: SubtitleTrack[] = [];
    for (const t of raw) {
      if (!t.languageCode) continue;
      tracks.push({
        id: trackKey(t.languageCode, t.kind ?? ''),
        language: t.languageCode,
        label: labelOf(t.name) ?? t.languageCode,
        format: 'vtt', // parsed from captured json3; no URL is ever fetched
        sdh: t.kind === 'asr', // deprioritized by pickSecondary, same as CC
      });
    }
    if (!tracks.length) return null;
    return { platform: 'youtube', titleId, tracks };
  },

  async loadTrack(track: SubtitleTrack): Promise<SubtitleCue[]> {
    const [languageCode, kind = ''] = track.id.split('|');
    return requestTimedtext(languageCode ?? track.language, kind);
  },

  getVideoElement: () =>
    document.querySelector<HTMLVideoElement>('video.html5-main-video, #movie_player video, video'),

  getOverlayContainer(video) {
    return document.querySelector<HTMLElement>('#movie_player') ?? nearestPlayerContainer(video);
  },
};
