import { describe, expect, it } from 'vitest';
import { parseTtml } from '../src/core/parsers/ttml';

const wrap = (attrs: string, body: string) =>
  `<?xml version="1.0" encoding="UTF-8"?>
<tt xmlns="http://www.w3.org/ns/ttml" xmlns:ttp="http://www.w3.org/ns/ttml#parameter" ${attrs}>
  <body><div>${body}</div></body>
</tt>`;

describe('parseTtml', () => {
  it('parses clock times and converts <br/> to newlines', () => {
    const cues = parseTtml(
      wrap('', '<p begin="00:00:01.000" end="00:00:02.000">Hello<br/>world</p>'),
    );
    expect(cues).toEqual([{ start: 1, end: 2, text: 'Hello\nworld' }]);
  });

  it('parses Netflix-style tick times using ttp:tickRate', () => {
    const cues = parseTtml(
      wrap(
        'ttp:tickRate="10000000"',
        '<p begin="10000000t" end="25000000t">Tick</p>',
      ),
    );
    expect(cues).toEqual([{ start: 1, end: 2.5, text: 'Tick' }]);
  });

  it('derives end from dur when end is missing', () => {
    const cues = parseTtml(wrap('', '<p begin="2s" dur="1.5s">Dur</p>'));
    expect(cues).toEqual([{ start: 2, end: 3.5, text: 'Dur' }]);
  });

  it('skips cues without usable timing and returns [] on invalid XML', () => {
    expect(parseTtml(wrap('', '<p>No timing</p>'))).toEqual([]);
    expect(parseTtml('<tt><unclosed')).toEqual([]);
  });
});
