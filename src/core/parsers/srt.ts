import type { SubtitleCue } from '../types';
import { parseClock, stripMarkup } from './text';

const TIMING = /(\d{1,2}:\d{2}:\d{2}[.,]\d{1,3})\s*-->\s*(\d{1,2}:\d{2}:\d{2}[.,]\d{1,3})/;

/** Parse SubRip (.srt). Included for completeness / user-imported files. */
export function parseSrt(input: string): SubtitleCue[] {
  const cues: SubtitleCue[] = [];
  const text = input.replace(/\r\n?/g, '\n');
  for (const block of text.split(/\n\n+/)) {
    const lines = block.split('\n').filter((l) => l.length > 0);
    if (lines.length < 2) continue;
    let idx = 0;
    if (/^\d+$/.test(lines[0]!.trim())) idx = 1; // sequence number
    const m = idx < lines.length ? TIMING.exec(lines[idx]!) : null;
    if (!m || !m[1] || !m[2]) continue;
    const start = parseClock(m[1]);
    const end = parseClock(m[2]);
    if (Number.isNaN(start) || Number.isNaN(end)) continue;
    const body = stripMarkup(lines.slice(idx + 1).join('\n'));
    if (body) cues.push({ start, end, text: body });
  }
  return cues;
}
