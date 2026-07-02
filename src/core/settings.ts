import { browser } from 'wxt/browser';

export interface Settings {
  /** Master on/off for the secondary subtitle overlay. */
  enabled: boolean;
  /**
   * Preferred secondary language codes in priority order. When a title is
   * loaded, the first available match becomes the secondary track.
   * e.g. ["zh-Hans", "zh", "en"].
   */
  secondaryLanguages: string[];
  /** Font size of the secondary line, in px. */
  fontSize: number;
  /** CSS color of the secondary line. */
  color: string;
  /** Vertical offset above the player's native subtitle area, in px. */
  offset: number;
  /** Optional text background for readability. */
  background: boolean;
}

export const DEFAULT_SETTINGS: Settings = {
  enabled: true,
  secondaryLanguages: ['en'],
  fontSize: 22,
  color: '#ffe479',
  offset: 90,
  background: true,
};

const KEY = 'settings';

export async function loadSettings(): Promise<Settings> {
  const stored = await browser.storage.local.get(KEY);
  return { ...DEFAULT_SETTINGS, ...(stored[KEY] as Partial<Settings> | undefined) };
}

export async function saveSettings(patch: Partial<Settings>): Promise<Settings> {
  const next = { ...(await loadSettings()), ...patch };
  await browser.storage.local.set({ [KEY]: next });
  return next;
}

/** Subscribe to settings changes (fires with the full, merged settings). */
export function onSettingsChanged(cb: (s: Settings) => void): () => void {
  const listener = (
    changes: Record<string, { newValue?: unknown }>,
    area: string,
  ) => {
    if (area === 'local' && changes[KEY]) {
      cb({ ...DEFAULT_SETTINGS, ...(changes[KEY].newValue as Partial<Settings>) });
    }
  };
  browser.storage.onChanged.addListener(listener);
  return () => browser.storage.onChanged.removeListener(listener);
}
