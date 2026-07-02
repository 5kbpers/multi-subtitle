import { defineConfig } from 'wxt';

export default defineConfig({
  srcDir: '.',
  manifest: {
    name: 'Multi-Subtitle',
    description:
      "Dual native subtitles across Netflix, YouTube, Disney+, Max, Prime Video, Apple TV+, Crunchyroll, Viki, Hulu and more. No AI, no cloud — it uses the platforms' own subtitle tracks.",
    permissions: ['storage'],
    // The subtitle segments live on CDNs (cloudfront/akamai/...) whose hostnames
    // vary per title, so the background fetcher needs broad host access. This is
    // the same trade-off every dual-subtitle extension makes. Reviewers will ask
    // about it — the justification is "download subtitle files the player already
    // requested." Narrow this later if we can enumerate the CDN hosts.
    host_permissions: ['<all_urls>'],
    // The MAIN-world hook is injected by the content script via injectScript(),
    // so the page must be allowed to load it. WXT converts this to the MV2 string
    // form for Firefox automatically.
    web_accessible_resources: [
      {
        resources: ['page-hook.js'],
        matches: ['<all_urls>'],
      },
    ],
    browser_specific_settings: {
      gecko: {
        id: 'multi-subtitle@local.dev',
        strict_min_version: '109.0',
      },
    },
  },
});
