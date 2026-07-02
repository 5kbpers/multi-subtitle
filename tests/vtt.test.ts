import { describe, expect, it } from 'vitest';
import { parseVtt } from '../src/core/parsers/vtt';

describe('parseVtt', () => {
  it('parses cues, skipping header and identifier lines', () => {
    const cues = parseVtt(
      [
        'WEBVTT',
        '',
        '1',
        '00:00:01.000 --> 00:00:02.500',
        'Hello',
        '',
        '00:01:00.000 --> 00:01:03.000',
        'Two',
        'lines',
      ].join('\n'),
    );
    expect(cues).toEqual([
      { start: 1, end: 2.5, text: 'Hello' },
      { start: 60, end: 63, text: 'Two\nlines' },
    ]);
  });

  it('supports MM:SS.mmm short timestamps and CRLF', () => {
    const cues = parseVtt('WEBVTT\r\n\r\n01:05.250 --> 01:06.000\r\nHi\r\n');
    expect(cues).toEqual([{ start: 65.25, end: 66, text: 'Hi' }]);
  });

  it('strips markup and drops empty cues', () => {
    const cues = parseVtt(
      'WEBVTT\n\n00:00:01.000 --> 00:00:02.000\n<c.yellow><i>Styled</i></c>\n\n00:00:03.000 --> 00:00:04.000\n<c></c>',
    );
    expect(cues).toEqual([{ start: 1, end: 2, text: 'Styled' }]);
  });

  it('applies X-TIMESTAMP-MAP with MPEGTS first', () => {
    const cues = parseVtt(
      'WEBVTT\nX-TIMESTAMP-MAP=MPEGTS:900000,LOCAL:00:00:00.000\n\n00:00:01.000 --> 00:00:02.000\nA',
    );
    // 900000 / 90000 = 10s presentation offset
    expect(cues).toEqual([{ start: 11, end: 12, text: 'A' }]);
  });

  it('applies X-TIMESTAMP-MAP with LOCAL first (spec allows either order)', () => {
    const cues = parseVtt(
      'WEBVTT\nX-TIMESTAMP-MAP=LOCAL:00:00:00.000,MPEGTS:900000\n\n00:00:01.000 --> 00:00:02.000\nA',
    );
    expect(cues).toEqual([{ start: 11, end: 12, text: 'A' }]);
  });

  it('adds the manual offset on top of the timestamp map', () => {
    const cues = parseVtt('WEBVTT\n\n00:00:01.000 --> 00:00:02.000\nA', 5);
    expect(cues).toEqual([{ start: 6, end: 7, text: 'A' }]);
  });
});
