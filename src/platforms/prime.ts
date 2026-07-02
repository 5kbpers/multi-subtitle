import type { PlatformAdapter } from './adapter';
import { nearestPlayerContainer } from './adapter';
import type { SubtitleCue, SubtitleTrack, TrackList } from '../core/types';
import { fetchText } from '../core/net';
import { parseTtml } from '../core/parsers/ttml';

/**
 * Amazon Prime Video. EXPERIMENTAL.
 *
 * Prime returns subtitle descriptors (DFXP/TTML, sometimes SMPTE-TT) from its
 * playback-resources API. The exact JSON shape varies by storefront and needs
 * live inspection to pin down (see docs/platforms.md). The shape below matches
 * the commonly-seen `subtitleUrls: [{ url, languageCode, displayName, type }]`.
 */
interface PrimeSub {
  url?: string;
  languageCode?: string;
  displayName?: string;
  type?: string; // "subtitle" | "dialog" | "forced" | ...
}
interface PrimePayload {
  subtitleUrls?: PrimeSub[];
  forcedNarratives?: PrimeSub[];
}

export const primeAdapter: PlatformAdapter = {
  platform: 'prime',

  matches: (host) => /(^|\.)primevideo\.com$/.test(host) || /(^|\.)amazon\./.test(host),

  normalize(titleId, payload): TrackList | null {
    const p = payload as PrimePayload;
    const list = [
      ...(p.subtitleUrls ?? []),
      ...(p.forcedNarratives ?? []).map((s) => ({ ...s, type: 'forced' })),
    ];
    const tracks: SubtitleTrack[] = [];
    for (const s of list) {
      if (!s.url) continue;
      const language = s.languageCode ?? 'und';
      tracks.push({
        id: `${language}-${tracks.length}`,
        language,
        label: s.displayName ?? language,
        format: 'ttml', // Prime ships DFXP; parseTtml handles it
        forced: s.type === 'forced',
        url: s.url,
      });
    }
    if (!tracks.length) return null;
    return { platform: 'prime', titleId, tracks };
  },

  async loadTrack(track: SubtitleTrack): Promise<SubtitleCue[]> {
    if (!track.url) return [];
    return parseTtml(await fetchText(track.url));
  },

  getVideoElement: () =>
    document.querySelector<HTMLVideoElement>('video.rendererContainer, video'),

  getOverlayContainer(video) {
    return (
      document.querySelector<HTMLElement>('.webPlayerContainer, .rendererContainer') ??
      nearestPlayerContainer(video)
    );
  },
};
