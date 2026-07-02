import { defineContentScript } from 'wxt/sandbox';
import { PLATFORM_HOSTS } from '../src/core/hosts';
import { installHooks } from '../src/platforms/hooks';

/**
 * MAIN-world content script that wraps the page's own JSON.parse / fetch / XHR
 * to capture subtitle metadata (see src/platforms/hooks.ts).
 *
 * Declared in the manifest with `world: "MAIN"` instead of being DOM-injected
 * via injectScript(): sites that enforce Trusted Types (YouTube does, via
 * `require-trusted-types-for 'script'`) block the script.src sink that
 * injectScript relies on, which silently disabled the whole extension there.
 * Manifest registration bypasses page CSP entirely and runs earlier.
 */
export default defineContentScript({
  matches: PLATFORM_HOSTS,
  runAt: 'document_start',
  allFrames: true,
  world: 'MAIN',
  main() {
    installHooks();
  },
});
