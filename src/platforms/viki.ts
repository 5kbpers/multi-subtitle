import type { PlatformAdapter } from './adapter';
import { nearestPlayerContainer } from './adapter';
import type { SubtitleCue, SubtitleTrack, TrackList } from '../core/types';
import { fetchText } from '../core/net';
import { parseVtt } from '../core/parsers/vtt';
import { parseSrt } from '../core/parsers/srt';

/**
 * Viki. EXPERIMENTAL — volunteer-subtitled Asian dramas, often 10+ languages.
 * The playback API carries a `subtitles` array; field names vary by API
 * version, so normalize accepts the known aliases. `percentage` below a
 * threshold means a mostly-untranslated track — skip those.
 */
interface VikiSub {
  srclang?: string;
  code?: string;
  language?: string;
  src?: string;
  url?: string;
  label?: string;
  title?: string;
  percentage?: number;
}
interface VikiPayload {
  subtitles?: VikiSub[];
}

const MIN_COMPLETION = 50;

export const vikiAdapter: PlatformAdapter = {
  platform: 'viki',

  matches: (host) => /(^|\.)viki\.com$/.test(host),

  normalize(titleId, payload): TrackList | null {
    const subs = (payload as VikiPayload)?.subtitles;
    if (!Array.isArray(subs)) return null;
    const tracks: SubtitleTrack[] = [];
    for (const s of subs) {
      const url = s.src ?? s.url;
      const language = s.srclang ?? s.code ?? s.language;
      if (!url || !language) continue;
      if (typeof s.percentage === 'number' && s.percentage < MIN_COMPLETION) continue;
      tracks.push({
        id: `${language}-${tracks.length}`,
        language,
        label:
          (s.label ?? s.title ?? language) +
          (typeof s.percentage === 'number' && s.percentage < 100 ? ` (${s.percentage}%)` : ''),
        format: /\.srt(\?|$)/i.test(url) ? 'srt' : 'vtt',
        url,
      });
    }
    if (!tracks.length) return null;
    return { platform: 'viki', titleId, tracks };
  },

  async loadTrack(track: SubtitleTrack): Promise<SubtitleCue[]> {
    if (!track.url) return [];
    const text = await fetchText(track.url);
    return track.format === 'srt' ? parseSrt(text) : parseVtt(text);
  },

  getVideoElement: () => document.querySelector<HTMLVideoElement>('video'),

  getOverlayContainer(video) {
    return (
      document.querySelector<HTMLElement>('#video-player, [data-testid="video-player"]') ??
      nearestPlayerContainer(video)
    );
  },
};
