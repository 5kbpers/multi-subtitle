import type { PlatformAdapter } from './adapter';
import { nearestPlayerContainer } from './adapter';
import type { SubtitleCue, SubtitleTrack, TrackList } from '../core/types';
import { fetchText } from '../core/net';
import { parseVtt } from '../core/parsers/vtt';
import { parseTtml } from '../core/parsers/ttml';

/**
 * Hulu. EXPERIMENTAL — the playlist API response carries `transcripts_urls`,
 * a per-format map of per-language sidecar files: { webvtt: { en: url, … } }.
 */
interface HuluPayload {
  transcripts_urls?: Record<string, Record<string, string>>;
}

export const huluAdapter: PlatformAdapter = {
  platform: 'hulu',

  matches: (host) => /(^|\.)hulu\.com$/.test(host),

  normalize(titleId, payload): TrackList | null {
    const t = (payload as HuluPayload)?.transcripts_urls;
    if (!t) return null;
    // Prefer WebVTT; fall back to TTML/SMPTE if that's all there is.
    const [format, byLang] = t.webvtt
      ? (['vtt', t.webvtt] as const)
      : t.ttml
        ? (['ttml', t.ttml] as const)
        : (['vtt', {}] as const);
    const tracks: SubtitleTrack[] = [];
    for (const [language, url] of Object.entries(byLang)) {
      if (!url) continue;
      tracks.push({ id: `${language}-${tracks.length}`, language, label: language, format, url });
    }
    if (!tracks.length) return null;
    return { platform: 'hulu', titleId, tracks };
  },

  async loadTrack(track: SubtitleTrack): Promise<SubtitleCue[]> {
    if (!track.url) return [];
    const text = await fetchText(track.url);
    return track.format === 'ttml' ? parseTtml(text) : parseVtt(text);
  },

  getVideoElement: () => document.querySelector<HTMLVideoElement>('video'),

  getOverlayContainer(video) {
    return (
      document.querySelector<HTMLElement>('.PlayerContainer, #web-player-app, [data-testid="player-container"]') ??
      nearestPlayerContainer(video)
    );
  },
};
