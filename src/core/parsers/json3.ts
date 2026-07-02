import type { SubtitleCue } from '../types';

/**
 * Parse YouTube's json3 timedtext format:
 *   { wireMagic: "pb3", events: [{ tStartMs, dDurationMs, segs: [{ utf8 }] }] }
 * Events without text segments (window/position definitions) are skipped.
 */
interface Json3Event {
  tStartMs?: number;
  dDurationMs?: number;
  segs?: Array<{ utf8?: string }>;
}
interface Json3 {
  events?: Json3Event[];
}

export function parseJson3(input: string | unknown): SubtitleCue[] {
  const data: Json3 =
    typeof input === 'string' ? (JSON.parse(input) as Json3) : (input as Json3);
  const cues: SubtitleCue[] = [];
  for (const ev of data?.events ?? []) {
    if (ev.tStartMs == null || !ev.segs?.length) continue;
    const text = ev.segs.map((s) => s.utf8 ?? '').join('').trim();
    if (!text) continue;
    const start = ev.tStartMs / 1000;
    cues.push({ start, end: start + (ev.dDurationMs ?? 3000) / 1000, text });
  }
  return cues.sort((a, b) => a.start - b.start);
}
