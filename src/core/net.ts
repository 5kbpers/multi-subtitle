import { browser } from 'wxt/browser';
import type { FetchTextRequest, FetchTextResponse } from './messaging';

/**
 * Fetch a subtitle resource as text.
 *
 * Netflix's subtitle CDN is CORS-open, so a direct fetch from the content script
 * works. Other platforms' subtitle CDNs are not, so we fall back to the
 * background service worker, which has <all_urls> host permission and is exempt
 * from page CORS. Direct-first keeps the common path fast and avoids waking the
 * worker unnecessarily.
 */
export async function fetchText(url: string): Promise<string> {
  try {
    const res = await fetch(url, { credentials: 'omit' });
    if (res.ok) return await res.text();
  } catch {
    // fall through to background
  }
  const req: FetchTextRequest = { type: 'ms/fetchText', url };
  const res = (await browser.runtime.sendMessage(req)) as FetchTextResponse;
  if (!res?.ok || res.text == null) {
    throw new Error(res?.error ?? `Failed to fetch subtitle: ${url}`);
  }
  return res.text;
}
