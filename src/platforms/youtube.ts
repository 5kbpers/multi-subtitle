import type { PlatformAdapter } from './adapter';
import { nearestPlayerContainer } from './adapter';
import type { SubtitleCue, SubtitleTrack, TrackList } from '../core/types';
import { fetchText } from '../core/net';
import { parseVtt } from '../core/parsers/vtt';

/**
 * YouTube. Tracks come from the player response's caption renderer (captured by
 * the page hook). Appending `fmt=vtt` to a track's baseUrl makes the timedtext
 * endpoint return WebVTT, so the standard parser applies. ASR (auto-generated)
 * tracks are kept but flagged like SDH so human tracks win auto-selection.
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

const labelOf = (n?: YtName): string | undefined =>
  n?.simpleText ?? n?.runs?.map((r) => r.text ?? '').join('') ?? undefined;

export const youtubeAdapter: PlatformAdapter = {
  platform: 'youtube',

  matches: (host) => /(^|\.)youtube\.com$/.test(host),

  normalize(titleId, payload): TrackList | null {
    const raw = (payload as YtRenderer)?.captionTracks;
    if (!Array.isArray(raw)) return null;
    const tracks: SubtitleTrack[] = [];
    for (const t of raw) {
      if (!t.baseUrl || !t.languageCode) continue;
      tracks.push({
        id: t.vssId ?? `${t.languageCode}-${tracks.length}`,
        language: t.languageCode,
        label: labelOf(t.name) ?? t.languageCode,
        format: 'vtt',
        sdh: t.kind === 'asr', // deprioritized by pickSecondary, same as CC
        url: t.baseUrl + (t.baseUrl.includes('?') ? '&' : '?') + 'fmt=vtt',
      });
    }
    if (!tracks.length) return null;
    return { platform: 'youtube', titleId, tracks };
  },

  async loadTrack(track: SubtitleTrack): Promise<SubtitleCue[]> {
    if (!track.url) return [];
    return parseVtt(await fetchText(track.url));
  },

  getVideoElement: () =>
    document.querySelector<HTMLVideoElement>('video.html5-main-video, #movie_player video, video'),

  getOverlayContainer(video) {
    return document.querySelector<HTMLElement>('#movie_player') ?? nearestPlayerContainer(video);
  },
};
