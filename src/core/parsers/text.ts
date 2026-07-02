/** Strip HTML/markup tags and decode the handful of entities subtitles use. */
export function stripMarkup(input: string): string {
  return input
    .replace(/<[^>]+>/g, '')
    .replace(/&amp;/g, '&')
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>')
    .replace(/&#39;|&apos;/g, "'")
    .replace(/&quot;/g, '"')
    .replace(/&nbsp;/g, ' ')
    .replace(/[ \t]+\n/g, '\n')
    .trim();
}

/** Parse "HH:MM:SS.mmm" / "MM:SS.mmm" / "SS.mmm" (also with ',' ms sep) to seconds. */
export function parseClock(ts: string): number {
  const clean = ts.trim().replace(',', '.');
  const parts = clean.split(':').map(Number);
  if (parts.some((n) => Number.isNaN(n))) return NaN;
  let seconds = 0;
  for (const p of parts) seconds = seconds * 60 + p;
  return seconds;
}
