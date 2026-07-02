import { describe, expect, it, vi } from 'vitest';

vi.mock('../src/core/net', () => ({ fetchText: vi.fn() }));

import { youtubeAdapter } from '../src/platforms/youtube';

const RENDERER = {
  captionTracks: [
    {
      baseUrl: 'https://www.youtube.com/api/timedtext?v=abc&lang=en',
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
  it('builds vtt tracks with fmt=vtt appended and flags ASR like SDH', () => {
    const list = youtubeAdapter.normalize('abc', RENDERER);
    expect(list?.tracks).toHaveLength(2);
    expect(list?.tracks[0]).toMatchObject({
      id: '.en',
      language: 'en',
      label: 'English',
      sdh: false,
      url: 'https://www.youtube.com/api/timedtext?v=abc&lang=en&fmt=vtt',
    });
    expect(list?.tracks[1]).toMatchObject({
      label: 'English (auto-generated)',
      sdh: true, // ASR deprioritized so human tracks win auto-selection
    });
  });

  it('returns null when there are no caption tracks', () => {
    expect(youtubeAdapter.normalize('abc', {})).toBeNull();
    expect(youtubeAdapter.normalize('abc', { captionTracks: [] })).toBeNull();
  });
});
