import { defineContentScript } from 'wxt/sandbox';
import { injectScript } from 'wxt/client';
import { PLATFORM_HOSTS } from '../src/core/hosts';
import { initContent } from '../src/core/content-main';

export default defineContentScript({
  matches: PLATFORM_HOSTS,
  // The subtitle manifest is requested very early, so we must install the page
  // hook before the site's own player code runs.
  runAt: 'document_start',
  // Some players live inside a same-site iframe (e.g. Crunchyroll's vilos).
  allFrames: true,
  async main() {
    // 1. Inject the MAIN-world hook that intercepts subtitle traffic.
    await injectScript('/page-hook.js', { keepInDom: true });
    // 2. Start the ISOLATED-world orchestrator that consumes what the hook posts.
    await initContent();
  },
});
