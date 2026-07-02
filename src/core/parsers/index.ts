import type { SubtitleCue, SubtitleFormat } from '../types';
import { parseVtt } from './vtt';
import { parseTtml } from './ttml';
import { parseSrt } from './srt';
import { parseAss } from './ass';

export { parseVtt } from './vtt';
export { parseTtml } from './ttml';
export { parseSrt } from './srt';
export { parseAss } from './ass';

/** Parse subtitle text of a known format into normalized, sorted cues. */
export function parseCues(text: string, format: SubtitleFormat): SubtitleCue[] {
  let cues: SubtitleCue[];
  switch (format) {
    case 'vtt':
      cues = parseVtt(text);
      break;
    case 'ttml':
      cues = parseTtml(text);
      break;
    case 'srt':
      cues = parseSrt(text);
      break;
    case 'ass':
      cues = parseAss(text);
      break;
    case 'image':
      // Image-based (bitmap) subtitles can't be shown as text. Callers should
      // avoid selecting these; return empty so the engine no-ops gracefully.
      cues = [];
      break;
  }
  return cues.sort((a, b) => a.start - b.start);
}
