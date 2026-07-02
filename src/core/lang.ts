import type { SubtitleTrack } from './types';

/** Normalize a language tag to its primary subtag, lowercased. "zh-Hans" -> "zh". */
export function baseLang(code: string): string {
  return code.toLowerCase().split(/[-_]/)[0] ?? code.toLowerCase();
}

/**
 * Pick the best secondary track for the user's preferred languages.
 *
 * Preference order wins first; within a language, non-forced and non-SDH tracks
 * are preferred (plain dialogue reads better as a learning track). An exact tag
 * match ("zh-Hans" == "zh-Hans") beats a base-language match ("zh-Hans" ~ "zh").
 * Image-based tracks are never selectable (can't render as text).
 */
export function pickSecondary(
  tracks: SubtitleTrack[],
  preferred: string[],
): SubtitleTrack | undefined {
  const usable = tracks.filter((t) => t.format !== 'image');
  for (const want of preferred) {
    const wantExact = want.toLowerCase();
    const wantBase = baseLang(want);
    const matches = usable.filter(
      (t) => t.language.toLowerCase() === wantExact || baseLang(t.language) === wantBase,
    );
    if (matches.length === 0) continue;
    matches.sort((a, b) => score(a, wantExact) - score(b, wantExact));
    return matches[0];
  }
  return undefined;
}

function score(t: SubtitleTrack, wantExact: string): number {
  let s = 0;
  if (t.language.toLowerCase() !== wantExact) s += 1; // prefer exact tag
  if (t.forced) s += 4;
  if (t.sdh) s += 2;
  return s;
}
