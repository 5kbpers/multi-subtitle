import type { SubtitleCue } from '../types';
import { parseClock, stripMarkup } from './text';

/**
 * Parse TTML / DFXP / IMSC subtitles (Netflix "dfxp-ls-sdh", Prime DFXP).
 * Handles clock times ("00:01:02.500") and offset times ("62.5s", "150f").
 * Uses DOMParser, so this must run in a DOM context (content script / page).
 */
export function parseTtml(input: string): SubtitleCue[] {
  const doc = new DOMParser().parseFromString(input, 'application/xml');
  if (doc.querySelector('parsererror')) return [];

  const tickRate = readNumberAttr(doc.documentElement, 'ttp:tickRate');
  const frameRate = readNumberAttr(doc.documentElement, 'ttp:frameRate') ?? 24;

  const toSeconds = (v: string | null): number => {
    if (!v) return NaN;
    const t = v.trim();
    let m: RegExpExecArray | null;
    if ((m = /^([\d.]+)s$/.exec(t))) return Number(m[1]);
    if ((m = /^([\d.]+)ms$/.exec(t))) return Number(m[1]) / 1000;
    if ((m = /^([\d.]+)t$/.exec(t)) && tickRate) return Number(m[1]) / tickRate;
    if ((m = /^([\d.]+)f$/.exec(t))) return Number(m[1]) / frameRate;
    return parseClock(t);
  };

  const cues: SubtitleCue[] = [];
  const nodes = doc.getElementsByTagName('p');
  for (let i = 0; i < nodes.length; i++) {
    const p = nodes[i]!;
    const start = toSeconds(p.getAttribute('begin'));
    let end = toSeconds(p.getAttribute('end'));
    const dur = toSeconds(p.getAttribute('dur'));
    if (Number.isNaN(end) && !Number.isNaN(start) && !Number.isNaN(dur)) end = start + dur;
    if (Number.isNaN(start) || Number.isNaN(end)) continue;
    // Turn <br/> into newlines before stripping the rest of the markup. XML
    // serialization re-adds xmlns attributes (<br xmlns="…"/>), so allow any.
    const html = p.innerHTML.replace(/<br\b[^>]*>/gi, '\n');
    const body = stripMarkup(html);
    if (body) cues.push({ start, end, text: body });
  }
  return cues;
}

function readNumberAttr(el: Element, name: string): number | undefined {
  const raw = el.getAttribute(name);
  const n = raw == null ? NaN : Number(raw);
  return Number.isNaN(n) ? undefined : n;
}
