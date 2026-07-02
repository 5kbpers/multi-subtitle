import type { PlatformAdapter } from './adapter';
import { nearestPlayerContainer } from './adapter';
import type { SubtitleCue, SubtitleFormat, SubtitleTrack, TrackList } from '../core/types';
import { fetchText } from '../core/net';
import { parseCues } from '../core/parsers';

/**
 * Crunchyroll. The play service returns per-locale subtitle descriptors,
 * usually in ASS format. Newer responses are a map keyed by locale; older
 * player APIs used an array — normalize handles both.
 */
interface CrSub {
  locale?: string;
  language?: string;
  url?: string;
  format?: string; // 'ass' | 'vtt' | 'srt'
}
interface CrPayload {
  subtitles?: Record<string, CrSub> | CrSub[];
}

function toFormat(f: string | undefined): SubtitleFormat {
  if (f === 'vtt' || f === 'srt') return f;
  return 'ass';
}

export const crunchyrollAdapter: PlatformAdapter = {
  platform: 'crunchyroll',

  matches: (host) => /(^|\.)crunchyroll\.com$/.test(host),

  normalize(titleId, payload): TrackList | null {
    const subs = (payload as CrPayload)?.subtitles;
    if (!subs) return null;
    const list: CrSub[] = Array.isArray(subs) ? subs : Object.values(subs);
    const tracks: SubtitleTrack[] = [];
    for (const s of list) {
      if (!s.url) continue;
      const language = s.locale ?? s.language ?? 'und';
      tracks.push({
        id: `${language}-${tracks.length}`,
        language,
        label: language,
        format: toFormat(s.format),
        url: s.url,
      });
    }
    if (!tracks.length) return null;
    return { platform: 'crunchyroll', titleId, tracks };
  },

  async loadTrack(track: SubtitleTrack): Promise<SubtitleCue[]> {
    if (!track.url) return [];
    return parseCues(await fetchText(track.url), track.format);
  },

  getVideoElement: () => document.querySelector<HTMLVideoElement>('video'),

  getOverlayContainer(video) {
    return (
      document.querySelector<HTMLElement>('#vilos, .video-player-wrapper, [data-testid="vilos-player"]') ??
      nearestPlayerContainer(video)
    );
  },
};
