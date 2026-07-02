import type { PlatformAdapter } from './adapter';
import { nearestPlayerContainer } from './adapter';
import type { Platform, SubtitleCue, SubtitleTrack, TrackList } from '../core/types';
import { loadHlsVttTrack, parseMasterSubtitles } from '../core/hls';

interface HlsCapture {
  masterUrl: string;
  master: string;
}

/**
 * Factory for the HLS+WebVTT platforms (Disney+, Max, Apple TV+). They differ
 * only in host matching and where the player container lives; subtitle handling
 * is identical (parse master playlist -> pick rendition -> stitch VTT segments).
 */
export function createHlsAdapter(opts: {
  platform: Platform;
  hostRe: RegExp;
  containerSelectors: string[];
}): PlatformAdapter {
  return {
    platform: opts.platform,

    matches: (host) => opts.hostRe.test(host),

    normalize(titleId, payload): TrackList | null {
      const cap = payload as HlsCapture;
      if (!cap?.master || !cap.masterUrl) return null;
      const tracks = parseMasterSubtitles(cap.master, cap.masterUrl);
      if (!tracks.length) return null;
      return { platform: opts.platform, titleId, tracks };
    },

    async loadTrack(track: SubtitleTrack): Promise<SubtitleCue[]> {
      if (!track.hlsMediaUrl) return [];
      return loadHlsVttTrack(track.hlsMediaUrl);
    },

    getVideoElement: () => document.querySelector<HTMLVideoElement>('video'),

    getOverlayContainer(video) {
      for (const sel of opts.containerSelectors) {
        const el = document.querySelector<HTMLElement>(sel);
        if (el) return el;
      }
      return nearestPlayerContainer(video);
    },
  };
}

export const disneyAdapter = createHlsAdapter({
  platform: 'disney',
  hostRe: /(^|\.)(disneyplus|hotstar)\.com$/,
  containerSelectors: ['.btm-media-overlays-container', '.hudson-container', '#hudson-wrapper'],
});

export const maxAdapter = createHlsAdapter({
  platform: 'max',
  hostRe: /(^|\.)(max|hbomax)\.com$/,
  containerSelectors: ['[data-testid="player"]', '.player-container'],
});

export const appletvAdapter = createHlsAdapter({
  platform: 'appletv',
  hostRe: /(^|\.)tv\.apple\.com$/,
  containerSelectors: ['.video-container', '.player-container', 'apple-tv-plus-player'],
});

export const paramountAdapter = createHlsAdapter({
  platform: 'paramount',
  hostRe: /(^|\.)paramountplus\.com$/,
  containerSelectors: ['[data-testid="player-container"]', '.video-player', '#player-wrapper'],
});

export const peacockAdapter = createHlsAdapter({
  platform: 'peacock',
  hostRe: /(^|\.)peacocktv\.com$/,
  containerSelectors: ['.playback-container', '.video-container', '[data-testid="playback"]'],
});
