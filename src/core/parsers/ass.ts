import type { SubtitleCue } from '../types';
import { parseClock } from './text';

/**
 * Parse ASS/SSA subtitles (Crunchyroll's primary format). Only the [Events]
 * section matters: a Format: line names the fields, Dialogue: lines carry them.
 * Timestamps are "H:MM:SS.cc" (centiseconds) — parseClock handles them.
 */
export function parseAss(input: string): SubtitleCue[] {
  const cues: SubtitleCue[] = [];
  let fields: string[] | null = null;
  let inEvents = false;

  for (const line of input.replace(/\r\n?/g, '\n').split('\n')) {
    if (line.startsWith('[')) {
      inEvents = /^\[Events\]/i.test(line.trim());
      continue;
    }
    if (!inEvents) continue;

    if (/^Format\s*:/i.test(line)) {
      fields = line
        .slice(line.indexOf(':') + 1)
        .split(',')
        .map((f) => f.trim().toLowerCase());
      continue;
    }
    if (!/^Dialogue\s*:/i.test(line)) continue;

    const f = fields ?? [
      'layer', 'start', 'end', 'style', 'name',
      'marginl', 'marginr', 'marginv', 'effect', 'text',
    ];
    const textIdx = f.indexOf('text');
    if (textIdx < 0) continue;
    const parts = line.slice(line.indexOf(':') + 1).split(',');
    if (parts.length <= textIdx) continue;

    const start = parseClock(parts[f.indexOf('start')] ?? '');
    const end = parseClock(parts[f.indexOf('end')] ?? '');
    if (Number.isNaN(start) || Number.isNaN(end)) continue;

    // The Text field is last and may itself contain commas — rejoin.
    const text = parts
      .slice(textIdx)
      .join(',')
      .replace(/\{[^}]*\}/g, '') // override tags: {\an8}, {\i1}, karaoke, …
      .replace(/\\N|\\n/g, '\n')
      .replace(/\\h/g, ' ')
      .trim();
    if (text) cues.push({ start, end, text });
  }
  return cues.sort((a, b) => a.start - b.start);
}
