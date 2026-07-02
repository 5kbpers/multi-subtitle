import { describe, expect, it } from 'vitest';
import { youtubeAdapter } from '../src/platforms/youtube';
import { parseJson3 } from '../src/core/parsers/json3';

const RENDERER = {
  captionTracks: [
    {
      baseUrl: 'https://www.youtube.com/api/timedtext?v=abc&lang=en', // poisoned/unused
      languageCode: 'en',
      name: { simpleText: 'English' },
      vssId: '.en',
    },
    {
      baseUrl: 'https://www.youtube.com/api/timedtext?v=abc&lang=en&kind=asr',
      languageCode: 'en',
      name: { runs: [{ text: 'English (auto-generated)' }] },
      kind: 'asr',
      vssId: 'a.en',
    },
  ],
};

describe('youtubeAdapter.normalize', () => {
  it('builds tracks keyed by lang|kind and flags ASR like SDH', () => {
    const list = youtubeAdapter.normalize('abc', RENDERER);
    expect(list?.tracks).toHaveLength(2);
    expect(list?.tracks[0]).toMatchObject({
      id: 'en|',
      language: 'en',
      label: 'English',
      sdh: false,
    });
    expect(list?.tracks[0]?.url).toBeUndefined(); // POT-signed URLs are never fetched
    expect(list?.tracks[1]).toMatchObject({
      id: 'en|asr',
      label: 'English (auto-generated)',
      sdh: true, // ASR deprioritized so human tracks win auto-selection
    });
  });

  it('ignores timedtext captures and empty track lists', () => {
    expect(youtubeAdapter.normalize('abc', { timedtext: { lang: 'en', kind: '', json: {} } })).toBeNull();
    expect(youtubeAdapter.normalize('abc', {})).toBeNull();
    expect(youtubeAdapter.normalize('abc', { captionTracks: [] })).toBeNull();
  });
});

describe('parseJson3', () => {
  it('converts events to cues, skipping styling-only events', () => {
    const cues = parseJson3({
      wireMagic: 'pb3',
      events: [
        { tStartMs: 0, dDurationMs: 0 }, // window definition, no segs
        { tStartMs: 1000, dDurationMs: 1500, segs: [{ utf8: 'Hello ' }, { utf8: 'world' }] },
        { tStartMs: 3000, dDurationMs: 1000, segs: [{ utf8: '\n' }] }, // whitespace only
      ],
    });
    expect(cues).toEqual([{ start: 1, end: 2.5, text: 'Hello world' }]);
  });

  it('accepts a JSON string and defaults missing durations', () => {
    const cues = parseJson3('{"events":[{"tStartMs":500,"segs":[{"utf8":"Hi"}]}]}');
    expect(cues).toEqual([{ start: 0.5, end: 3.5, text: 'Hi' }]);
  });
});
