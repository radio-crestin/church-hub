import type { Plugin, PluginOption } from 'vite'
import { VitePWA } from 'vite-plugin-pwa'

import { securityPolicyVersion } from './deploy/securityHeaders'

/**
 * The public web app (T-168): the same client, built with its own entry
 * (`src/publicApp.tsx`) as a PWA for static hosting on Cloudflare Pages.
 * Its service worker precaches the app (the browser server and its
 * sqlite-wasm too, T-175) and keeps the church's reads from the bucket, so
 * it opens and works offline.
 */
export const isPublicAppBuild = process.env.VITE_PUBLIC_APP === '1'

/** Base path: `/` on Pages; a preview serves it under its own path. */
export const publicAppBase = process.env.VITE_PUBLIC_BASE || '/'

/**
 * Paths on the hub (docs/backend-endpoint.md, "One host") the web app never
 * answers: the backend under `/api` (its sign-in callbacks and listener
 * page), the bucket under `/cdn`.
 */
const OTHER_SERVICES = /^\/(api|cdn)(\/|$)/
/** The landing page's own pages on the hub; the web app's root elsewhere. */
const LANDING_PAGES = /^\/(en\/?)?$/
/**
 * The landing page's demo (features/demo): always from the network, whose
 * headers let the landing frame it; the precached page's forbid framing.
 */
const DEMO_PAGES = /^\/demo(\/|$)/

/** The desktop entry in index.html, swapped for the public app's. */
function publicEntry(): Plugin {
  return {
    name: 'church-hub-public-entry',
    transformIndexHtml: {
      // Before Vite reads the entry scripts out of the page.
      order: 'pre',
      // Its loading page takes the sign-in page's column (index.html).
      handler: (html) =>
        html
          .replace('/src/router.tsx', '/src/publicApp.tsx')
          .replace(
            '<div id="loading-screen"',
            '<div id="loading-screen" data-web-app',
          ),
    },
  }
}

/**
 * Mixes the security headers' fingerprint into every script's hash: a
 * worker obeys the CSP its own file was served with, and that file is
 * cached for a year (Cloudflare, the browser, the service worker's
 * precache), so a policy change gives every script a new name. Also in the
 * worker build (vite.config.ts).
 */
export function securityPolicyInHashes(): Plugin {
  const version = securityPolicyVersion()
  return {
    name: 'church-hub-security-policy-in-hashes',
    augmentChunkHash: () => version,
  }
}

/**
 * PostHog with its extensions (replay, exception capture) bundled in, so it
 * never loads scripts from its CDN at run time: the web app's CSP allows
 * its own scripts only. posthog.ts sets `disable_external_dependency_loading`.
 */
function posthogWithoutExternalScripts(): Plugin {
  return {
    name: 'church-hub-posthog-no-external',
    enforce: 'pre',
    resolveId(source, importer) {
      if (source !== 'posthog-js') return null
      return this.resolve(
        'posthog-js/dist/module.full.no-external.js',
        importer,
        {
          skipSelf: true,
        },
      )
    },
  }
}

export function publicAppPlugins(): PluginOption[] {
  return [
    publicEntry(),
    posthogWithoutExternalScripts(),
    securityPolicyInHashes(),
    VitePWA({
      registerType: 'autoUpdate',
      // index.html already links public/site.webmanifest.
      manifest: false,
      workbox: {
        globPatterns: ['**/*.{js,css,html,png,svg,ico,woff2,webmanifest,wasm}'],
        // The app's largest chunks and the browser server are a few MB.
        maximumFileSizeToCacheInBytes: 8 * 1024 * 1024,
        navigateFallback: 'index.html',
        navigateFallbackDenylist: [OTHER_SERVICES, LANDING_PAGES, DEMO_PAGES],
        // `/` is not the app's page by default: on the hub it is the landing.
        directoryIndex: null,
        runtimeCaching: [
          {
            // `/` and `/en/` (LANDING_PAGES; the worker gets this function's
            // source, so the pattern is written out): what the network
            // serves there (the landing on the hub, the app on its older
            // hosts), the app offline.
            urlPattern: ({ request, url }) =>
              request.mode === 'navigate' && /^\/(en\/?)?$/.test(url.pathname),
            handler: 'NetworkFirst',
            options: {
              cacheName: 'root-pages',
              networkTimeoutSeconds: 5,
              expiration: { maxEntries: 4 },
              plugins: [
                {
                  handlerDidError: async () =>
                    // Relative to the worker: the precached page.
                    (await caches.match('index.html', {
                      ignoreSearch: true,
                    })) ?? Response.error(),
                },
              ],
            },
          },
          {
            // head.json: the newest when online, the last one offline.
            urlPattern: ({ url }) =>
              url.pathname.includes('/churches/') &&
              url.pathname.endsWith('/head.json'),
            handler: 'NetworkFirst',
            options: {
              cacheName: 'church-head',
              networkTimeoutSeconds: 5,
              expiration: { maxEntries: 8 },
            },
          },
          {
            // Snapshots and segments never change once written.
            urlPattern: ({ url }) =>
              /\/churches\/[^/]+\/(snap|log)\//.test(url.pathname),
            handler: 'CacheFirst',
            options: {
              cacheName: 'church-library',
              expiration: { maxEntries: 200 },
            },
          },
          {
            // The church's media index (cloud-media): the newest when
            // online, the last one offline.
            urlPattern: ({ url }) =>
              /\/churches\/[^/]+\/media\/index\.json$/.test(url.pathname),
            handler: 'NetworkFirst',
            options: {
              cacheName: 'church-media-index',
              networkTimeoutSeconds: 5,
              expiration: { maxEntries: 8 },
            },
          },
          {
            // Media files are named by their content: kept once loaded, so
            // they show offline. Images load as <img> (opaque, status 0);
            // a video's range requests are answered from a whole copy.
            urlPattern: ({ url }) =>
              /\/churches\/[^/]+\/media\/[0-9a-f]{64}$/.test(url.pathname),
            handler: 'CacheFirst',
            options: {
              cacheName: 'church-media',
              cacheableResponse: { statuses: [0, 200] },
              rangeRequests: true,
              expiration: { maxEntries: 500, purgeOnQuotaError: true },
            },
          },
        ],
      },
    }),
  ]
}
