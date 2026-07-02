/**
 * Single source of truth for the sites we run on. Imported by both the build
 * config (wxt.config.ts, for the manifest) and runtime code (content.ts, for the
 * content-script `matches`). Kept dependency-free so importing it never pulls the
 * build tooling into a runtime bundle.
 */
export const PLATFORM_HOSTS = [
  '*://*.netflix.com/*',
  '*://*.disneyplus.com/*',
  '*://*.hotstar.com/*',
  '*://*.max.com/*',
  '*://*.hbomax.com/*',
  '*://*.primevideo.com/*',
  '*://*.amazon.com/*',
  '*://*.amazon.co.uk/*',
  '*://*.amazon.de/*',
  '*://*.amazon.co.jp/*',
  '*://tv.apple.com/*',
  '*://*.youtube.com/*',
  '*://*.crunchyroll.com/*',
  '*://*.viki.com/*',
  '*://*.hulu.com/*',
  '*://*.paramountplus.com/*',
  '*://*.peacocktv.com/*',
];
