import type { SubtitleCue } from '../types';
import { parseClock, stripMarkup } from './text';

const TIMING = /(\d{1,2}:\d{2}:\d{2}[.,]\d{1,3}|\d{1,2}:\d{2}[.,]\d{1,3})\s*-->\s*(\d{1,2}:\d{2}:\d{2}[.,]\d{1,3}|\d{1,2}:\d{2}[.,]\d{1,3})/;

/**
 * Parse WebVTT. `offset` (seconds) is added to every cue time — used when
 * concatenating HLS segment files, each of which has its own zero-based clock
 * unless it carries an X-TIMESTAMP-MAP.
 */
export function parseVtt(input: string, offset = 0): SubtitleCue[] {
  const cues: SubtitleCue[] = [];
  // Normalize newlines and split into blocks.
  const text = input.replace(/\r\n?/g, '\n');

  // WebVTT segments may carry: X-TIMESTAMP-MAP=MPEGTS:900000,LOCAL:00:00:00.000
  // which maps local cue time to the presentation timeline.
  // MPEGTS and LOCAL may appear in either order, so match them independently.
  let mapOffset = 0;
  const mapLine = /X-TIMESTAMP-MAP=[^\n]+/i.exec(text)?.[0];
  if (mapLine) {
    const mpegts = /MPEGTS:(\d+)/i.exec(mapLine)?.[1];
    const local = /LOCAL:(\d{1,2}:\d{2}:\d{2}[.,]\d{1,3})/i.exec(mapLine)?.[1];
    if (mpegts && local) {
      mapOffset = Number(mpegts) / 90000 - parseClock(local); // 90kHz clock
    }
  }

  for (const block of text.split(/\n\n+/)) {
    const lines = block.split('\n');
    let i = 0;
    // Optional cue identifier line before the timing line.
    if (i < lines.length && !TIMING.test(lines[i]!)) i++;
    if (i >= lines.length) continue;
    const m = TIMING.exec(lines[i]!);
    if (!m || !m[1] || !m[2]) continue;
    const start = parseClock(m[1]);
    const end = parseClock(m[2]);
    if (Number.isNaN(start) || Number.isNaN(end)) continue;
    const body = stripMarkup(lines.slice(i + 1).join('\n'));
    if (!body) continue;
    cues.push({ start: start + offset + mapOffset, end: end + offset + mapOffset, text: body });
  }
  return cues;
}
