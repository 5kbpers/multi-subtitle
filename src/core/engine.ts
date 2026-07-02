import type { SubtitleCue } from './types';
import { Overlay } from './renderer';
import type { Settings } from './settings';

/**
 * Drives the overlay: on every animation frame it looks up the cue active at the
 * video's currentTime and pushes its text to the overlay. Binary search keeps
 * lookup O(log n) even for feature-length cue lists.
 */
export class SubtitleEngine {
  private overlay = new Overlay();
  private cues: SubtitleCue[] = [];
  private video: HTMLVideoElement | null = null;
  private rafId = 0;
  private lastIdx = -1;
  private running = false;

  setSettings(s: Settings): void {
    this.overlay.applyStyle(s);
  }

  /** Bind to a player: the container hosts the overlay, video drives the clock. */
  attach(container: HTMLElement, video: HTMLVideoElement, s: Settings): void {
    this.video = video;
    this.overlay.mount(container);
    this.overlay.applyStyle(s);
  }

  setCues(cues: SubtitleCue[]): void {
    this.cues = cues;
    this.lastIdx = -1;
    if (cues.length && this.running) this.tick();
  }

  start(): void {
    if (this.running) return;
    this.running = true;
    this.loop();
  }

  stop(): void {
    this.running = false;
    if (this.rafId) cancelAnimationFrame(this.rafId);
    this.rafId = 0;
    this.overlay.setText('');
  }

  destroy(): void {
    this.stop();
    this.overlay.destroy();
  }

  private loop = (): void => {
    if (!this.running) return;
    this.tick();
    this.rafId = requestAnimationFrame(this.loop);
  };

  private tick(): void {
    const t = this.video?.currentTime ?? 0;
    const idx = this.search(t);
    if (idx === this.lastIdx) return;
    this.lastIdx = idx;
    this.overlay.setText(idx >= 0 ? this.cues[idx]!.text : '');
  }

  /** Index of the cue covering time `t`, or -1. Assumes cues sorted by start. */
  private search(t: number): number {
    const c = this.cues;
    let lo = 0;
    let hi = c.length - 1;
    let ans = -1;
    while (lo <= hi) {
      const mid = (lo + hi) >> 1;
      if (c[mid]!.start <= t) {
        ans = mid;
        lo = mid + 1;
      } else {
        hi = mid - 1;
      }
    }
    if (ans >= 0 && t <= c[ans]!.end) return ans;
    return -1;
  }
}
