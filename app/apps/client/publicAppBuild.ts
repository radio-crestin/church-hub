import type { Plugin, PluginOption } from 'vite'
import { VitePWA, type VitePWAOptions } from 'vite-plugin-pwa'

import { appLinkFiles } from './deploy/appLinkFiles'
import { securityPolicyVersion } from './deploy/securityHeaders'

/**
 * The public web app (T-168): the same client, built with its own entry
 * (`src/publicApp.tsx`) as a PWA for static hosting on Cloudflare Pages.
 * Its service worker precaches only the app's shell and keeps every other
 * file of the app once a page used it, with the church's reads from the
 * bucket, so what was opened once opens and works offline.
 */
export const isPublicAppBuild = process.env.VITE_PUBLIC_APP === '1'

/** Base path: `/` on Pages; a preview serves it under its own path. */
export const publicAppBase = process.env.VITE_PUBLIC_BASE || '/'

/*
 * The worker's navigation route tests these against the path and its query
 * (`/demo?lang=ro`), so each ends at a `/`, a `?` or the end.
 */
/**
 * Paths on the hub (docs/backend-endpoint.md, "One host") the web app never
 * answers: the backend under `/api` (its sign-in callbacks and listener
 * page), the bucket under `/cdn`.
 */
const OTHER_SERVICES = /^\/(api|cdn)([/?]|$)/
/**
 * Where a church's files are read from: a device's own address on the
 * backend (`/sync/read/<church>/<device>/<signature>/`), or the bucket's
 * path of an older one (`/churches/<id>-<secret>/`). Whole addresses: on
 * another origin Workbox takes a pattern only from its first character.
 */
const CHURCH_FILES = String.raw`^https?:\/\/[^?#]*\/(?:churches\/[^/]+|sync\/read\/[^/]+\/[^/]+\/[^/]+)\/`
const churchFile = (name: string) => new RegExp(`${CHURCH_FILES}${name}$`)
const CHURCH_HEAD = churchFile(String.raw`head\.json`)
const CHURCH_LIBRARY = churchFile(String.raw`(?:snap|log)\/[^/]+`)
const CHURCH_MEDIA_INDEX = churchFile(String.raw`media\/index\.json`)
const CHURCH_MEDIA = churchFile(String.raw`media\/[0-9a-f]{64}`)
/** The landing page's own pages on the hub; the web app's root elsewhere. */
const LANDING_PAGES = /^\/(en\/?)?(\?|$)/
/**
 * The landing page's demo (features/demo): always from the network, whose
 * headers let the landing frame it; the precached page's forbid framing.
 */
const DEMO_PAGES = /^\/demo([/?]|$)/
/** A livestream's player in another website: likewise, any site may frame it. */
const EMBED_PAGES = /^\/embed\//
/** The files iOS and Android read off the hub (appLinkFiles): never the app. */
const WELL_KNOWN = /^\/\.well-known\//

/** The files that let the hub's links open the store app, into the build. */
function appLinkFilesInBuild(): Plugin {
  return {
    name: 'church-hub-app-link-files',
    generateBundle() {
      for (const [fileName, source] of Object.entries(appLinkFiles())) {
        this.emitFile({ type: 'asset', fileName, source })
      }
    },
  }
}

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

const POSTHOG_SLIM = 'posthog-js/dist/module.slim.js'
const POSTHOG_WEB_APP = '\0church-hub-posthog-web-app'

/**
 * PostHog's slim build without its script loader, with the scripts its two
 * extensions (postHogModule.ts: the recorder, error capture) would fetch
 * bundled in: the web app's CSP allows its own scripts only. posthog.ts sets
 * `disable_external_dependency_loading`.
 */
function posthogWithoutExternalScripts(): Plugin {
  return {
    name: 'church-hub-posthog-no-external',
    enforce: 'pre',
    resolveId: (source) => (source === POSTHOG_SLIM ? POSTHOG_WEB_APP : null),
    load(id) {
      if (id !== POSTHOG_WEB_APP) return null
      return [
        "import 'posthog-js/dist/lazy-recorder.js'",
        "import 'posthog-js/dist/exception-autocapture.js'",
        "export * from 'posthog-js/dist/module.slim.no-external.js'",
        "export { default } from 'posthog-js/dist/module.slim.no-external.js'",
      ].join('\n')
    },
  }
}

type ManifestTransform = NonNullable<
  NonNullable<VitePWAOptions['workbox']>['manifestTransforms']
>[number]

/** The page, its icons and manifest: the shell beside the entry's files. */
const SHELL_PAGE_FILES = /^[^/]+\.(html|png|ico|webmanifest)$/

/**
 * The app's shell, all its service worker precaches: the page, its icons
 * and manifest, and the entry script with the scripts and styles it loads
 * at once (read off the bundle). Everything else (the app's routes, the
 * browser server, sqlite-wasm, fonts, PDF and Word export, legacy imports)
 * is kept once a page used it (runtimeCaching), never downloaded ahead but
 * for the pages' code on a device paired with its church (keepEveryPage).
 */
function appShell(): { plugin: Plugin; keepShell: ManifestTransform } {
  const entryFiles = new Set<string>()
  const plugin: Plugin = {
    name: 'church-hub-app-shell',
    generateBundle(_, bundle) {
      const add = (fileName: string) => {
        const chunk = bundle[fileName]
        if (entryFiles.has(fileName) || chunk?.type !== 'chunk') return
        entryFiles.add(fileName)
        for (const css of chunk.viteMetadata?.importedCss ?? []) {
          entryFiles.add(css)
        }
        for (const imported of chunk.imports) add(imported)
      }
      for (const chunk of Object.values(bundle)) {
        if (chunk.type === 'chunk' && chunk.isEntry) add(chunk.fileName)
      }
    },
  }
  const keepShell: ManifestTransform = (entries) => {
    const manifest = entries.filter(
      ({ url }) => SHELL_PAGE_FILES.test(url) || entryFiles.has(url),
    )
    const missing = [...entryFiles].filter(
      (file) => !manifest.some(({ url }) => url === file),
    )
    if (entryFiles.size === 0 || missing.length > 0) {
      throw new Error(`The app's shell is not all precached: ${missing}`)
    }
    return { manifest }
  }
  return { plugin, keepShell }
}

export function publicAppPlugins(): PluginOption[] {
  const shell = appShell()
  return [
    publicEntry(),
    posthogWithoutExternalScripts(),
    securityPolicyInHashes(),
    appLinkFilesInBuild(),
    shell.plugin,
    VitePWA({
      registerType: 'autoUpdate',
      // index.html already links public/site.webmanifest.
      manifest: false,
      workbox: {
        globPatterns: ['*.{html,png,ico,webmanifest}', 'assets/*.{js,css}'],
        manifestTransforms: [shell.keepShell],
        // Over it a file is left out before keepShell sees it: the entry
        // is about 1 MB; keepShell fails the build when it is missing.
        maximumFileSizeToCacheInBytes: 4 * 1024 * 1024,
        navigateFallback: 'index.html',
        navigateFallbackDenylist: [
          OTHER_SERVICES,
          LANDING_PAGES,
          DEMO_PAGES,
          EMBED_PAGES,
          WELL_KNOWN,
        ],
        // `/` is not the app's page by default: on the hub it is the landing.
        directoryIndex: null,
        runtimeCaching: [
          {
            // The app's other files (hashed, never changed), kept once a
            // page used them, the least used dropped first (one version has
            // about 580, and a paired device keeps every page's: keepEveryPage);
            // not the seed
            // fixtures (`.gz`), which the browser server keeps itself, nor
            // the themes' photos and videos (themeBackgroundsBuild.ts) and
            // the built-in gallery files (defaultBackgroundsBuild.ts), left
            // to the browser's HTTP cache (videos load by ranges).
            urlPattern: ({ sameOrigin, url }) =>
              sameOrigin &&
              url.pathname.includes('/assets/') &&
              !url.pathname.includes('/assets/theme-backgrounds/') &&
              !url.pathname.includes('/assets/default-backgrounds/') &&
              !url.pathname.endsWith('.gz'),
            handler: 'CacheFirst',
            options: {
              cacheName: 'app-files',
              expiration: { maxEntries: 800, purgeOnQuotaError: true },
            },
          },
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
            urlPattern: CHURCH_HEAD,
            handler: 'NetworkFirst',
            options: {
              cacheName: 'church-head',
              networkTimeoutSeconds: 5,
              expiration: { maxEntries: 8 },
            },
          },
          {
            // Snapshots and segments never change once written.
            urlPattern: CHURCH_LIBRARY,
            handler: 'CacheFirst',
            options: {
              cacheName: 'church-library',
              expiration: { maxEntries: 200 },
            },
          },
          {
            // The church's media index (cloud-media): the newest when
            // online, the last one offline.
            urlPattern: CHURCH_MEDIA_INDEX,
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
            urlPattern: CHURCH_MEDIA,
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
