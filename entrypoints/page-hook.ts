import { defineUnlistedScript } from 'wxt/sandbox';
import { installHooks } from '../src/platforms/hooks';

/**
 * Unlisted script bundled separately and injected into the page's MAIN world by
 * the content script (see content.ts -> injectScript). Running in the MAIN world
 * is what lets it wrap the page's own JSON.parse / fetch.
 */
export default defineUnlistedScript(() => {
  installHooks();
});
