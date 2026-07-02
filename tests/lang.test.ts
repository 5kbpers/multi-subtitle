import { describe, expect, it } from 'vitest';
import { pickSecondary } from '../src/core/lang';
import type { SubtitleTrack } from '../src/core/types';

const t = (over: Partial<SubtitleTrack>): SubtitleTrack => ({
  id: over.id ?? over.language ?? 'x',
  language: 'en',
  label: 'x',
  format: 'vtt',
  ...over,
});

describe('pickSecondary', () => {
  it('respects preference order across languages', () => {
    const tracks = [t({ language: 'fr' }), t({ language: 'zh-Hans' })];
    expect(pickSecondary(tracks, ['zh', 'fr'])?.language).toBe('zh-Hans');
    expect(pickSecondary(tracks, ['de', 'fr'])?.language).toBe('fr');
  });

  it('prefers exact tag over base-language match', () => {
    const tracks = [t({ id: 'a', language: 'zh-Hant' }), t({ id: 'b', language: 'zh-Hans' })];
    expect(pickSecondary(tracks, ['zh-Hans'])?.id).toBe('b');
  });

  it('prefers plain dialogue over forced and SDH variants', () => {
    const tracks = [
      t({ id: 'forced', language: 'en', forced: true }),
      t({ id: 'sdh', language: 'en', sdh: true }),
      t({ id: 'plain', language: 'en' }),
    ];
    expect(pickSecondary(tracks, ['en'])?.id).toBe('plain');
  });

  it('never picks image tracks and returns undefined when nothing matches', () => {
    expect(pickSecondary([t({ language: 'ja', format: 'image' })], ['ja'])).toBeUndefined();
    expect(pickSecondary([t({ language: 'en' })], ['ko'])).toBeUndefined();
  });
});
