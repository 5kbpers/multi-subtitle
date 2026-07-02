import { browser } from 'wxt/browser';
import { adapterForHost } from '../platforms';
import type { PlatformAdapter } from '../platforms/adapter';
import { isRawCapture } from './messaging';
import type { SubtitleTrack, TrackList } from './types';
import { SubtitleEngine } from './engine';
import { pickSecondary } from './lang';
import { loadSettings, onSettingsChanged, type Settings } from './settings';

/**
 * The content-script brain. Wiring:
 *   page hook --postMessage--> here --normalize--> TrackList
 *     --pick secondary lang--> adapter.loadTrack --> engine.setCues
 * Re-selection happens on title change and whenever settings change.
 */
export async function initContent(): Promise<void> {
  const adapter = adapterForHost(location.hostname);
  if (!adapter) return;

  const settings = await loadSettings();
  const state = new ContentState(adapter, settings);

  window.addEventListener('message', (ev: MessageEvent) => {
    if (ev.source !== window) return;
    const data = ev.data;
    if (!isRawCapture(data) || data.platform !== adapter.platform) return;
    const list = adapter.normalize(data.titleId, data.payload);
    if (list) state.onTrackList(list);
  });

  onSettingsChanged((s) => state.onSettings(s));

  // Notify the popup with current status on request.
  registerStatusResponder(state);
}

class ContentState {
  private engine = new SubtitleEngine();
  private current: TrackList | null = null;
  private selectedId: string | null = null;
  private loadToken = 0;

  constructor(private adapter: PlatformAdapter, private settings: Settings) {
    this.engine.setSettings(settings);
  }

  getStatus() {
    return {
      platform: this.adapter.platform,
      titleId: this.current?.titleId ?? null,
      tracks: this.current?.tracks.map((t) => ({
        id: t.id,
        language: t.language,
        label: t.label,
        forced: !!t.forced,
        sdh: !!t.sdh,
        image: t.format === 'image',
      })) ?? [],
      selectedId: this.selectedId,
      enabled: this.settings.enabled,
    };
  }

  onSettings(s: Settings): void {
    const langsChanged =
      s.secondaryLanguages.join(',') !== this.settings.secondaryLanguages.join(',');
    this.settings = s;
    this.engine.setSettings(s);
    if (!s.enabled) {
      this.engine.stop();
      return;
    }
    if (langsChanged || this.selectedId == null) this.reselect();
    else this.engine.start();
  }

  onTrackList(list: TrackList): void {
    // Ignore repeats of the same title (Netflix re-parses the manifest often).
    if (this.current?.titleId === list.titleId) {
      this.current = list; // refresh track descriptors
      return;
    }
    this.current = list;
    this.selectedId = null;
    this.reselect();
  }

  /** Pick a secondary track by user preference and load it. */
  reselect(): void {
    if (!this.settings.enabled || !this.current) return;
    const track = pickSecondary(this.current.tracks, this.settings.secondaryLanguages);
    if (!track) {
      this.selectedId = null;
      this.engine.stop();
      return;
    }
    void this.select(track);
  }

  /** Explicit selection (from popup). */
  selectById(id: string): void {
    const track = this.current?.tracks.find((t) => t.id === id);
    if (track) void this.select(track);
  }

  private async select(track: SubtitleTrack): Promise<void> {
    this.selectedId = track.id;
    const token = ++this.loadToken;
    if (!(await this.bindPlayer())) return;
    try {
      const cues = await this.adapter.loadTrack(track);
      if (token !== this.loadToken) return; // superseded
      this.engine.setCues(cues);
      this.engine.start();
    } catch (err) {
      console.warn('[multi-subtitle] failed to load track', track.language, err);
    }
  }

  /** Wait for the <video> to exist, then attach the overlay. */
  private async bindPlayer(): Promise<boolean> {
    for (let i = 0; i < 40; i++) {
      const video = this.adapter.getVideoElement();
      if (video) {
        const container = this.adapter.getOverlayContainer(video) ?? video.parentElement;
        if (container) {
          this.engine.attach(container, video, this.settings);
          return true;
        }
      }
      await delay(250);
    }
    return false;
  }
}

const delay = (ms: number) => new Promise<void>((r) => setTimeout(r, ms));

// --- popup <-> content status channel ---------------------------------------

function registerStatusResponder(state: ContentState): void {
  browser.runtime.onMessage.addListener((msg: unknown) => {
    const m = msg as { type?: string; id?: string };
    if (m?.type === 'ms/getStatus') return Promise.resolve(state.getStatus());
    if (m?.type === 'ms/selectTrack' && m.id) {
      state.selectById(m.id);
      return Promise.resolve({ ok: true });
    }
    return undefined;
  });
}
