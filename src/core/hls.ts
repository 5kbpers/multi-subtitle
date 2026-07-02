import type { SubtitleCue, SubtitleTrack } from './types';
import { fetchText } from './net';
import { parseVtt } from './parsers/vtt';

/** Resolve a possibly-relative URI against a base URL. */
function resolve(uri: string, base: string): string {
  try {
    return new URL(uri, base).href;
  } catch {
    return uri;
  }
}

/**
 * Parse subtitle tracks out of an HLS master playlist.
 *
 * Subtitle renditions appear as:
 *   #EXT-X-MEDIA:TYPE=SUBTITLES,GROUP-ID="subs",NAME="English",
 *     LANGUAGE="en",FORCED=NO,URI="subs/en/index.m3u8"
 */
export function parseMasterSubtitles(master: string, masterUrl: string): SubtitleTrack[] {
  const tracks: SubtitleTrack[] = [];
  let seq = 0;
  for (const line of master.split(/\r?\n/)) {
    if (!/^#EXT-X-MEDIA:/.test(line) || !/TYPE=SUBTITLES/.test(line)) continue;
    const attrs = parseAttrs(line.slice('#EXT-X-MEDIA:'.length));
    const uri = attrs.URI;
    if (!uri) continue;
    const language = attrs.LANGUAGE || attrs.NAME || `track-${seq}`;
    tracks.push({
      id: `hls-${attrs.GROUP_ID ?? 'subs'}-${language}-${seq++}`,
      language,
      label: attrs.NAME || language,
      format: 'vtt',
      forced: attrs.FORCED === 'YES',
      sdh: /CHARACTERISTICS=.*public\.accessibility/i.test(line),
      hlsMediaUrl: resolve(uri, masterUrl),
    });
  }
  return tracks;
}

/**
 * Load all WebVTT segments referenced by an HLS media playlist and concatenate
 * them into one cue list. Segments are fetched in parallel but stitched in
 * playlist order; each carries its own X-TIMESTAMP-MAP so no manual offset is
 * needed for well-formed streams.
 */
export async function loadHlsVttTrack(mediaUrl: string): Promise<SubtitleCue[]> {
  const playlist = await fetchText(mediaUrl);

  // Some providers point the rendition URI directly at a single WebVTT file
  // (no segmenting). Detect by content — VTT cue lines don't start with '#',
  // so the URI filter below would otherwise treat them as segment URLs.
  if (playlist.replace(/^\uFEFF/, '').trimStart().startsWith('WEBVTT')) {
    return parseVtt(playlist);
  }

  const segmentUris = playlist
    .split(/\r?\n/)
    .filter((l) => l.length > 0 && !l.startsWith('#'))
    .map((uri) => resolve(uri, mediaUrl));

  const texts = await Promise.all(
    segmentUris.map((u) => fetchText(u).catch(() => '')),
  );
  const all: SubtitleCue[] = [];
  for (const t of texts) {
    if (t) all.push(...parseVtt(t));
  }
  return dedupe(all.sort((a, b) => a.start - b.start));
}

/** Drop exact duplicate cues that appear at segment boundaries. */
function dedupe(cues: SubtitleCue[]): SubtitleCue[] {
  const out: SubtitleCue[] = [];
  for (const c of cues) {
    const prev = out[out.length - 1];
    if (prev && prev.start === c.start && prev.end === c.end && prev.text === c.text) continue;
    out.push(c);
  }
  return out;
}

/** Parse HLS attribute lists: KEY=VALUE,KEY="quoted value",... */
function parseAttrs(s: string): Record<string, string> {
  const out: Record<string, string> = {};
  const re = /([A-Z0-9-]+)=("[^"]*"|[^,]*)/g;
  let m: RegExpExecArray | null;
  while ((m = re.exec(s))) {
    const key = m[1]!.replace(/-/g, '_');
    let val = m[2] ?? '';
    if (val.startsWith('"') && val.endsWith('"')) val = val.slice(1, -1);
    out[key] = val;
  }
  return out;
}
