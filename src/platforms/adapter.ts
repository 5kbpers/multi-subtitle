import type { Platform, SubtitleCue, SubtitleTrack, TrackList } from '../core/types';

/**
 * A PlatformAdapter isolates everything platform-specific:
 *  - how to recognize the site (`matches`)
 *  - how to turn a raw hook capture into normalized tracks (`normalize`)
 *  - how to fetch/parse a chosen track's cues (`loadTrack`)
 *  - where the <video> and the overlay container live in the DOM
 *
 * The generic content orchestrator (content-main.ts) knows nothing else.
 */
export interface PlatformAdapter {
  readonly platform: Platform;

  matches(host: string): boolean;

  /** Convert a RawCapture.payload from this platform's hook into a TrackList. */
  normalize(titleId: string, payload: unknown): TrackList | null;

  loadTrack(track: SubtitleTrack): Promise<SubtitleCue[]>;

  /** The playing <video>, or null if not present yet. */
  getVideoElement(): HTMLVideoElement | null;

  /** Element to anchor the overlay to (should contain the video). */
  getOverlayContainer(video: HTMLVideoElement): HTMLElement | null;
}

/** Default container: the video's positioned ancestor, falling back to parent. */
export function nearestPlayerContainer(video: HTMLVideoElement): HTMLElement {
  let el: HTMLElement | null = video.parentElement;
  while (el && el.parentElement) {
    const style = getComputedStyle(el);
    if (style.position !== 'static') return el;
    el = el.parentElement;
  }
  return video.parentElement ?? document.body;
}
