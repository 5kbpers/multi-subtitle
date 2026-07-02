import { defineBackground } from 'wxt/sandbox';
import { browser } from 'wxt/browser';
import type { FetchTextRequest, FetchTextResponse } from '../src/core/messaging';

/**
 * The background service worker exists for one job: download subtitle files that
 * the content script can't fetch directly because of CORS. It has <all_urls>
 * host permission, so extension-initiated fetches bypass page CORS.
 */
export default defineBackground(() => {
  browser.runtime.onMessage.addListener(
    (msg: unknown, _sender, sendResponse: (r: FetchTextResponse) => void) => {
      const req = msg as Partial<FetchTextRequest>;
      if (req?.type !== 'ms/fetchText' || !req.url) return;
      fetch(req.url, { credentials: 'omit' })
        .then(async (res) => {
          if (!res.ok) throw new Error(`HTTP ${res.status}`);
          sendResponse({ ok: true, text: await res.text() });
        })
        .catch((err: unknown) =>
          sendResponse({ ok: false, error: err instanceof Error ? err.message : String(err) }),
        );
      return true; // keep the message channel open for the async response
    },
  );
});
