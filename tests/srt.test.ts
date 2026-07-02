import { describe, expect, it } from 'vitest';
import { parseSrt } from '../src/core/parsers/srt';

describe('parseSrt', () => {
  it('parses numbered blocks with comma millisecond separators', () => {
    const cues = parseSrt(
      ['1', '00:00:01,000 --> 00:00:02,000', 'One', '', '2', '00:00:03,500 --> 00:00:04,000', '<i>Two</i>'].join(
        '\n',
      ),
    );
    expect(cues).toEqual([
      { start: 1, end: 2, text: 'One' },
      { start: 3.5, end: 4, text: 'Two' },
    ]);
  });

  it('tolerates blocks without a sequence number', () => {
    const cues = parseSrt('00:00:01,000 --> 00:00:02,000\nHi');
    expect(cues).toEqual([{ start: 1, end: 2, text: 'Hi' }]);
  });
});
