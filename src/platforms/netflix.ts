import type { PlatformAdapter } from './adapter';
import { nearestPlayerContainer } from './adapter';
import type { SubtitleCue, SubtitleFormat, SubtitleTrack, TrackList } from '../core/types';
import { fetchText } from '../core/net';
import { parseVtt } from '../core/parsers/vtt';
import { parseTtml } from '../core/parsers/ttml';

// Netflix downloadable format keys, best (text, cleanest) first.
const FMT_WEBVTT = 'webvtt-lssdh-ios8';
const FMT_DFXP = 'dfxp-ls-sdh';
const FMT_IMAGE = 'nflx-cmisc'; // bitmap subs (e.g. some JA/ZH) — not text-renderable

interface NfxDownloadable {
  urls?: Array<{ url: string }>;
  downloadUrls?: Record<string, string>;
}
interface NfxTrack {
  language?: string;
  languageDescription?: string;
  isForcedNarrative?: boolean;
  isNoneTrack?: boolean;
  rawTrackType?: string;
  new_track_id?: string;
  trackType?: string;
  ttDownloadables?: Record<string, NfxDownloadable>;
}

function firstUrl(d: NfxDownloadable | undefined): string | undefined {
  if (!d) return undefined;
  if (d.urls?.length) return d.urls[0]!.url;
  if (d.downloadUrls) {
    const vals = Object.values(d.downloadUrls);
    if (vals.length) return vals[0];
  }
  return undefined;
}

export const netflixAdapter: PlatformAdapter = {
  platform: 'netflix',

  matches: (host) => /(^|\.)netflix\.com$/.test(host),

  normalize(titleId, payload): TrackList | null {
    const raw = payload as NfxTrack[];
    if (!Array.isArray(raw)) return null;
    const tracks: SubtitleTrack[] = [];
    for (const t of raw) {
      if (t.isNoneTrack || !t.ttDownloadables) continue;
      const dls = t.ttDownloadables;
      let format: SubtitleFormat;
      let url: string | undefined;
      if (dls[FMT_WEBVTT]) {
        format = 'vtt';
        url = firstUrl(dls[FMT_WEBVTT]);
      } else if (dls[FMT_DFXP]) {
        format = 'ttml';
        url = firstUrl(dls[FMT_DFXP]);
      } else if (dls[FMT_IMAGE]) {
        format = 'image'; // listed but not selectable — user sees it's image-based
      } else {
        continue;
      }
      const language = t.language ?? 'und';
      tracks.push({
        id: t.new_track_id ?? `${language}-${tracks.length}`,
        language,
        label: t.languageDescription ?? language,
        format,
        forced: !!t.isForcedNarrative,
        sdh: (t.rawTrackType ?? t.trackType) === 'closedcaptions',
        url,
      });
    }
    if (!tracks.length) return null;
    return { platform: 'netflix', titleId, tracks };
  },

  async loadTrack(track: SubtitleTrack): Promise<SubtitleCue[]> {
    if (!track.url) return [];
    const text = await fetchText(track.url);
    return track.format === 'ttml' ? parseTtml(text) : parseVtt(text);
  },

  getVideoElement: () => document.querySelector<HTMLVideoElement>('video'),

  getOverlayContainer(video) {
    return (
      document.querySelector<HTMLElement>('.watch-video--player-view') ??
      nearestPlayerContainer(video)
    );
  },
};
