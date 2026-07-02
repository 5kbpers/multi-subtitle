export type Platform =
  | 'netflix'
  | 'disney'
  | 'max'
  | 'prime'
  | 'appletv'
  | 'youtube'
  | 'crunchyroll'
  | 'viki'
  | 'hulu'
  | 'paramount'
  | 'peacock';

export type SubtitleFormat = 'vtt' | 'ttml' | 'srt' | 'ass' | 'image';

/** A single timed subtitle line. Times are in seconds. */
export interface SubtitleCue {
  start: number;
  end: number;
  /** Plain text; may contain '\n' for multi-line cues. HTML is stripped. */
  text: string;
}

/**
 * A subtitle track descriptor. `cues` may be pre-loaded, or the track may only
 * carry the info needed to fetch them later (`url` for a single file, or
 * `segments`/`master` for HLS). The owning adapter's `loadTrack` resolves cues.
 */
export interface SubtitleTrack {
  /** Stable id within a title, used for selection persistence. */
  id: string;
  /** BCP-47-ish language code as the platform reports it, e.g. "en", "zh-Hans". */
  language: string;
  /** Human-facing label, e.g. "English", "中文（简体）". */
  label: string;
  format: SubtitleFormat;
  /** True for forced-narrative / foreign-parts-only tracks. */
  forced?: boolean;
  /** True for SDH / CC tracks. */
  sdh?: boolean;

  // --- one of the following describes how to load the cues ---
  /** Single-file subtitle URL (Netflix WebVTT/DFXP, Prime DFXP). */
  url?: string;
  /** HLS media-playlist URL (Disney+/Max/Apple TV+ sidecar WebVTT). */
  hlsMediaUrl?: string;
  /** Pre-parsed cues (e.g. captured inline). */
  cues?: SubtitleCue[];
}

/** Normalized set of subtitle tracks for the currently-playing title. */
export interface TrackList {
  platform: Platform;
  /** Platform title id; used to detect title changes. */
  titleId: string;
  tracks: SubtitleTrack[];
}
