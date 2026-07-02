import { beforeEach, describe, expect, it, vi } from 'vitest';

vi.mock('../src/core/net', () => ({ fetchText: vi.fn() }));

import { fetchText } from '../src/core/net';
import { loadHlsVttTrack, parseMasterSubtitles } from '../src/core/hls';

const mockFetch = vi.mocked(fetchText);

const MASTER = [
  '#EXTM3U',
  '#EXT-X-MEDIA:TYPE=SUBTITLES,GROUP-ID="subs",NAME="English, CC",LANGUAGE="en",FORCED=NO,CHARACTERISTICS="public.accessibility.transcribes-spoken-dialog",URI="subs/en/index.m3u8"',
  '#EXT-X-MEDIA:TYPE=SUBTITLES,GROUP-ID="subs",NAME="Français",LANGUAGE="fr",FORCED=YES,URI="https://cdn.example.com/fr.m3u8"',
  '#EXT-X-MEDIA:TYPE=AUDIO,GROUP-ID="aud",NAME="English",LANGUAGE="en",URI="audio/en.m3u8"',
].join('\n');

describe('parseMasterSubtitles', () => {
  it('extracts subtitle renditions only, resolving relative URIs', () => {
    const tracks = parseMasterSubtitles(MASTER, 'https://cdn.example.com/title/master.m3u8');
    expect(tracks).toHaveLength(2);
    expect(tracks[0]).toMatchObject({
      language: 'en',
      label: 'English, CC', // quoted value containing a comma survives attr parsing
      sdh: true,
      forced: false,
      hlsMediaUrl: 'https://cdn.example.com/title/subs/en/index.m3u8',
    });
    expect(tracks[1]).toMatchObject({
      language: 'fr',
      forced: true,
      hlsMediaUrl: 'https://cdn.example.com/fr.m3u8',
    });
  });

  it('returns [] when no subtitle media is present', () => {
    expect(parseMasterSubtitles('#EXTM3U\n#EXT-X-STREAM-INF:BANDWIDTH=1', 'https://x/m.m3u8')).toEqual([]);
  });
});

describe('loadHlsVttTrack', () => {
  // Braces matter: mockReset() returns the mock, and vitest treats a
  // beforeEach return value as a cleanup hook (called with no args).
  beforeEach(() => {
    mockFetch.mockReset();
  });

  it('fetches and stitches segments listed in a media playlist', async () => {
    mockFetch.mockImplementation(async (url: string) => {
      if (url.endsWith('index.m3u8')) {
        return '#EXTM3U\n#EXTINF:4,\nseg1.vtt\n#EXTINF:4,\nseg2.vtt\n#EXT-X-ENDLIST';
      }
      if (url.endsWith('seg1.vtt')) {
        return 'WEBVTT\nX-TIMESTAMP-MAP=MPEGTS:0,LOCAL:00:00:00.000\n\n00:00:01.000 --> 00:00:02.000\nOne';
      }
      return 'WEBVTT\nX-TIMESTAMP-MAP=MPEGTS:360000,LOCAL:00:00:00.000\n\n00:00:01.000 --> 00:00:02.000\nTwo';
    });
    const cues = await loadHlsVttTrack('https://cdn.example.com/subs/index.m3u8');
    expect(cues).toEqual([
      { start: 1, end: 2, text: 'One' },
      { start: 5, end: 6, text: 'Two' }, // 360000/90000 = 4s offset
    ]);
    expect(mockFetch).toHaveBeenCalledWith('https://cdn.example.com/subs/seg1.vtt');
  });

  it('parses a rendition URI that points directly at a WebVTT file', async () => {
    mockFetch.mockResolvedValueOnce('﻿WEBVTT\n\n00:00:01.000 --> 00:00:02.000\nDirect');
    const cues = await loadHlsVttTrack('https://cdn.example.com/subs/en.m3u8');
    expect(cues).toEqual([{ start: 1, end: 2, text: 'Direct' }]);
    // Must NOT try to fetch cue lines as if they were segment URIs.
    expect(mockFetch).toHaveBeenCalledTimes(1);
  });

  it('drops exact duplicate cues at segment boundaries and survives failed segments', async () => {
    mockFetch.mockImplementation(async (url: string) => {
      if (url.endsWith('index.m3u8')) return '#EXTM3U\nseg1.vtt\nseg2.vtt\nbad.vtt';
      if (url.endsWith('bad.vtt')) throw new Error('403');
      return 'WEBVTT\n\n00:00:01.000 --> 00:00:02.000\nSame';
    });
    const cues = await loadHlsVttTrack('https://cdn.example.com/subs/index.m3u8');
    expect(cues).toEqual([{ start: 1, end: 2, text: 'Same' }]);
  });
});
