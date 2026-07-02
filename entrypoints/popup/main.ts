import { browser } from 'wxt/browser';
import { loadSettings, saveSettings, type Settings } from '../../src/core/settings';

interface TrackInfo {
  id: string;
  language: string;
  label: string;
  forced: boolean;
  sdh: boolean;
  image: boolean;
}
interface Status {
  platform: string;
  titleId: string | null;
  tracks: TrackInfo[];
  selectedId: string | null;
  enabled: boolean;
}

const $ = <T extends HTMLElement>(id: string) => document.getElementById(id) as T;

async function activeTabId(): Promise<number | undefined> {
  const [tab] = await browser.tabs.query({ active: true, currentWindow: true });
  return tab?.id;
}

async function getStatus(): Promise<Status | null> {
  const id = await activeTabId();
  if (id == null) return null;
  try {
    return (await browser.tabs.sendMessage(id, { type: 'ms/getStatus' })) as Status;
  } catch {
    return null; // no content script on this tab
  }
}

async function selectTrack(trackId: string): Promise<void> {
  const id = await activeTabId();
  if (id != null) await browser.tabs.sendMessage(id, { type: 'ms/selectTrack', id: trackId });
}

function renderStatus(status: Status | null): void {
  const dot = $('dot');
  const text = $('statusText');
  const select = $<HTMLSelectElement>('secondary');
  dot.className = 'dot';
  select.innerHTML = '';

  if (!status) {
    text.textContent = 'Open a supported streaming site and start playback.';
    select.disabled = true;
    return;
  }
  if (!status.tracks.length) {
    dot.classList.add('warn');
    text.textContent = `${status.platform}: waiting for subtitles… start playing a title.`;
    select.disabled = true;
    return;
  }
  dot.classList.add('on');
  text.textContent = `${status.platform}: ${status.tracks.length} subtitle tracks available.`;
  select.disabled = false;
  for (const t of status.tracks) {
    const opt = document.createElement('option');
    opt.value = t.id;
    const tags = [t.forced ? 'forced' : '', t.sdh ? 'SDH' : '', t.image ? 'image (not selectable)' : '']
      .filter(Boolean)
      .join(', ');
    opt.textContent = tags ? `${t.label} (${tags})` : t.label;
    opt.disabled = t.image;
    if (t.id === status.selectedId) opt.selected = true;
    select.appendChild(opt);
  }
  select.onchange = () => void selectTrack(select.value);
}

/** Mirror the overlay's styling onto the mini preview line (scaled down). */
function updatePreview(s: Settings): void {
  const line = $('previewLine');
  line.style.color = s.color;
  line.style.fontSize = `${Math.round(s.fontSize * 0.6)}px`;
  line.classList.toggle('no-bg', !s.background);
}

function bindSettings(s: Settings): void {
  const enabled = $<HTMLInputElement>('enabled');
  const prefs = $<HTMLInputElement>('prefs');
  const fontSize = $<HTMLInputElement>('fontSize');
  const fontSizeVal = $('fontSizeVal');
  const offset = $<HTMLInputElement>('offset');
  const offsetVal = $('offsetVal');
  const color = $<HTMLInputElement>('color');
  const background = $<HTMLInputElement>('background');

  enabled.checked = s.enabled;
  prefs.value = s.secondaryLanguages.join(', ');
  fontSize.value = String(s.fontSize);
  fontSizeVal.textContent = `${s.fontSize}`;
  offset.value = String(s.offset);
  offsetVal.textContent = `${s.offset}`;
  color.value = s.color;
  background.checked = s.background;

  const save = (patch: Partial<Settings>) => void saveSettings(patch).then(updatePreview);

  enabled.onchange = () => save({ enabled: enabled.checked });
  prefs.onchange = () =>
    save({
      secondaryLanguages: prefs.value.split(',').map((x) => x.trim()).filter(Boolean),
    });
  fontSize.oninput = () => {
    fontSizeVal.textContent = fontSize.value;
    save({ fontSize: Number(fontSize.value) });
  };
  offset.oninput = () => {
    offsetVal.textContent = offset.value;
    save({ offset: Number(offset.value) });
  };
  color.oninput = () => save({ color: color.value });
  background.onchange = () => save({ background: background.checked });

  updatePreview(s);
}

async function main(): Promise<void> {
  bindSettings(await loadSettings());
  renderStatus(await getStatus());
  // Track state changes while the popup stays open (tracks appear once
  // playback starts). Skip refreshes while the user is in the select.
  setInterval(() => {
    if (document.activeElement?.id === 'secondary') return;
    void getStatus().then(renderStatus);
  }, 2000);
}

void main();
