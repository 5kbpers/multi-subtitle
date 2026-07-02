import { defineContentScript } from 'wxt/sandbox';
import { PLATFORM_HOSTS } from '../src/core/hosts';
import { initContent } from '../src/core/content-main';

// The MAIN-world hook is a separate manifest-declared content script
// (page-hook.content.ts) — DOM injection is blocked by Trusted Types on
// YouTube. This isolated-world script only orchestrates.
export default defineContentScript({
  matches: PLATFORM_HOSTS,
  runAt: 'document_start',
  // Some players live inside a same-site iframe (e.g. Crunchyroll's vilos).
  allFrames: true,
  async main() {
    await initContent();
  },
});
