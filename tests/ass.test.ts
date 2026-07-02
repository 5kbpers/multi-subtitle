import { describe, expect, it } from 'vitest';
import { parseAss } from '../src/core/parsers/ass';

const ASS = `[Script Info]
Title: Example

[V4+ Styles]
Format: Name, Fontname
Style: Default,Arial

[Events]
Format: Layer, Start, End, Style, Name, MarginL, MarginR, MarginV, Effect, Text
Dialogue: 0,0:00:01.00,0:00:02.50,Default,,0,0,0,,{\\an8}Hello!
Dialogue: 0,0:00:05.00,0:00:06.00,Default,,0,0,0,,Line one\\NLine two
Dialogue: 0,0:00:03.00,0:00:04.00,Default,,0,0,0,,Comma, inside, text
`;

describe('parseAss', () => {
  it('parses Dialogue lines, strips override tags, sorts by start', () => {
    const cues = parseAss(ASS);
    expect(cues).toEqual([
      { start: 1, end: 2.5, text: 'Hello!' },
      { start: 3, end: 4, text: 'Comma, inside, text' },
      { start: 5, end: 6, text: 'Line one\nLine two' },
    ]);
  });

  it('ignores non-Events sections and returns [] for empty input', () => {
    expect(parseAss('[Script Info]\nTitle: x')).toEqual([]);
    expect(parseAss('')).toEqual([]);
  });

  it('falls back to the standard field order when Format is missing', () => {
    const cues = parseAss('[Events]\nDialogue: 0,0:00:01.00,0:00:02.00,Default,,0,0,0,,Hi');
    expect(cues).toEqual([{ start: 1, end: 2, text: 'Hi' }]);
  });
});
