import type { Platform } from './types';

/**
 * Protocol between the page-world hook (MAIN world) and the content script
 * (ISOLATED world). They can only talk via window.postMessage, so every message
 * is tagged with SOURCE to distinguish ours from the page's own traffic.
 */
export const HOOK_SOURCE = 'multi-subtitle/hook';

/** Raw, un-normalized capture posted by a platform hook. */
export interface RawCapture {
  source: typeof HOOK_SOURCE;
  platform: Platform;
  /** Platform title id (movieId / contentId / ...). */
  titleId: string;
  /**
   * Opaque, platform-specific payload. The matching PlatformAdapter.normalize()
   * knows how to turn this into SubtitleTrack[].
   */
  payload: unknown;
}

export function isRawCapture(data: unknown): data is RawCapture {
  return (
    typeof data === 'object' &&
    data !== null &&
    (data as { source?: unknown }).source === HOOK_SOURCE
  );
}

// --- Content -> hook: platform commands (currently YouTube only) -------------

export const CMD_SOURCE = 'multi-subtitle/cmd';

/**
 * Ask the MAIN-world hook to make the platform's own player fetch a subtitle
 * track (YouTube: timedtext URLs are POT-signed and unfetchable from any other
 * context, so the player must do it — we capture the response).
 */
export interface HookCommand {
  source: typeof CMD_SOURCE;
  platform: Platform;
  cmd: 'fetchTrack';
  track: { languageCode: string; kind?: string };
}

export function isHookCommand(data: unknown): data is HookCommand {
  return (
    typeof data === 'object' &&
    data !== null &&
    (data as { source?: unknown }).source === CMD_SOURCE
  );
}

// --- Background <-> content: CORS-free subtitle download ---------------------

export interface FetchTextRequest {
  type: 'ms/fetchText';
  url: string;
}

export interface FetchTextResponse {
  ok: boolean;
  text?: string;
  error?: string;
}
