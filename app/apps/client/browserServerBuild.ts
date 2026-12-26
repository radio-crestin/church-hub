import { readFileSync } from 'node:fs'
import { fileURLToPath } from 'node:url'
import { gzipSync } from 'node:zlib'
import { normalizePath, type Plugin } from 'vite'

import {
  DEFAULT_BACKGROUNDS_MODULE,
  defaultBackgroundsModule,
} from './defaultBackgroundsBuild'
import { linkedDemoSongsUrl, publishedDemoSongs } from './demoSongsBuild'
import { servedPart, splitSongLibrary } from './songLibraryBuild'
import {
  FIRST_SONGS,
  LATER_SONGS,
} from './src/features/browser-server/worker/songLibraryParts'
import {
  type BuiltInMedia,
  THEME_BACKGROUNDS_MODULE,
  themeBackgroundsModule,
} from './themeBackgroundsBuild'

/**
 * Builds the server's own modules into the browser-server worker
 * (src/features/browser-server/worker): the web app runs the server's HTTP
 * API on sqlite-wasm when no church PC answers. Only Bun's and Node's
 * built-ins and a few server files are swapped; every route and service is
 * the server's, unchanged (T-175, measured in the T-170 spike).
 */

// Forward slashes on Windows too, or a swapped file is a second module instance.
const here = (path: string) =>
  normalizePath(fileURLToPath(new URL(path, import.meta.url)))

const SHIMS_DIR = './src/features/browser-server/worker/shims/'
const shim = (name: string) => here(`${SHIMS_DIR}${name}`)

/** Built-ins a browser package stands in for. */
const PACKAGE_SHIMS: Record<string, string> = {
  'node:path': 'pathe',
  path: 'pathe',
  'node:buffer': 'buffer',
  buffer: 'buffer',
}

/** Built-ins with a browser version of their own. */
const SHIMS: Record<string, string> = {
  'bun:sqlite': shim('bunSqlite.ts'),
  'node:crypto': shim('nodeCrypto.ts'),
  crypto: shim('nodeCrypto.ts'),
  'node:async_hooks': shim('asyncHooks.ts'),
  async_hooks: shim('asyncHooks.ts'),
}

/** The server files the browser replaces (paths under apps/server/src/). */
const SERVER_FILE_SWAPS: Record<string, string> = {
  'db/connection.ts': shim('connection.ts'),
  'db/writeSoon.ts': shim('writeSoon.ts'),
  'service/heavy-work/runHeavyJob.ts': shim('runHeavyJob.ts'),
  'service/heavy-work/request-body/withKeptBody.ts': shim('withKeptBody.ts'),
  'service/songs/noticeSongsIndexed.ts': shim('noticeSongsIndexed.ts'),
  'service/analytics/analyticsConfig.ts': shim('analyticsConfig.ts'),
  'db/fixtures/readFixtureFile.ts': shim('readFixtureFile.ts'),
  'service/sync/cloud/getInstallation.ts': shim('installation.ts'),
  'service/sync/cloud/gzipJsonBody.ts': shim('gzipJsonBody.ts'),
  'service/sync/cloud/round/roundLimits.ts': shim('roundLimits.ts'),
  'service/slide-templates/theme-backgrounds/serveThemeBackground.ts': shim(
    'serveThemeBackground.ts',
  ),
  'service/slide-templates/theme-backgrounds/movingBackgroundDownloads.ts':
    shim('movingBackgroundDownloads.ts'),
  'service/secret-store/sealSecret.ts': shim('sealSecret.ts'),
  'service/secret-store/openSecret.ts': shim('openSecret.ts'),
  'service/background-media/listLocalBackgroundMedia.ts': shim(
    'localBackgroundMedia.ts',
  ),
  'service/background-media/findLocalBackgroundMedia.ts': shim(
    'localBackgroundMedia.ts',
  ),
  'service/background-media/deleteLocalBackgroundMedia.ts': shim(
    'localBackgroundMedia.ts',
  ),
  'service/background-media/saveBackgroundMedia.ts': shim(
    'saveBackgroundMedia.ts',
  ),
  'service/cloud-media/pendingMediaDeletes.ts': shim('pendingMediaDeletes.ts'),
  'service/cloud-media/keepCloudMediaCopy.ts': shim('keepCloudMediaCopy.ts'),
  'service/background-media/serveMediaFile.ts': shim('serveMediaFile.ts'),
  'service/background-media/stills/serveMediaStill.ts':
    shim('serveMediaStill.ts'),
  'routes/mixing-agents.ts': shim('mixingAgentRoutes.ts'),
  'openapi/paths/mixing-agents.ts': shim('mixingAgentRoutes.ts'),
  'routes/mixing-hostfx-plugins.ts': shim('mixingHostFxPluginRoutes.ts'),
  'service/mixing/terminals/launch/sessionFiles.ts': shim(
    'terminalSessionFiles.ts',
  ),
  'service/mixing/console/createDriver.ts': shim('createDriver.ts'),
  'service/chat-keys/keepsChatKeys.ts': shim('keepsChatKeys.ts'),
}

/**
 * Packages for what only the PC does: hardware (MIDI, audio, OBS), Google,
 * AI with the PC's keys, telemetry, the WebRTC answerer, music files.
 */
const SERVER_ONLY_PACKAGES = [
  '@ai-sdk/anthropic',
  '@ai-sdk/google',
  '@ai-sdk/openai',
  '@google/genai',
  'ai',
  'audify',
  'easymidi',
  'google-auth-library',
  'googleapis',
  'music-metadata',
  'posthog-node',
  'ppt-to-text',
  'spessasynth_core',
  'werift',
]

const NODE_BUILTINS = new Set([
  'assert',
  'child_process',
  'dgram',
  'dns',
  'events',
  'fs',
  'fs/promises',
  'http',
  'https',
  'module',
  'net',
  'os',
  'path',
  'process',
  'readline',
  'stream',
  'stream/promises',
  'tls',
  'url',
  'util',
  'worker_threads',
  'zlib',
])

const STUB_PREFIX = '\0server-stub:'
const THEME_BACKGROUNDS = '\0theme-backgrounds'
const DEFAULT_BACKGROUNDS = '\0default-backgrounds'
const FIXTURE_PREFIX = '\0fixture-url:'

function isStubbed(id: string): boolean {
  return (
    id === 'bun' ||
    id.startsWith('bun:') ||
    id.startsWith('node:') ||
    NODE_BUILTINS.has(id) ||
    SERVER_ONLY_PACKAGES.some(
      (name) => id === name || id.startsWith(`${name}/`),
    )
  )
}

const serverPath = (path?: string) => path?.split('/apps/server/src/')[1]

/**
 * What a PC-only module is in the browser: a stand-in that answers anything
 * and logs (debug), once per name, when the server calls it. The routes that need
 * the PC are refused before they run (worker/pcOnlyRoutes.ts), so a call
 * reaching one is worth a look.
 */
const stubModule = (name: string) => `const warned = new Set()
const stub = (path) => new Proxy(function () {}, {
  get: (_t, key) => key === Symbol.toPrimitive ? () => path : key === 'then' ? undefined : stub(path + '.' + String(key)),
  apply: () => { if (!warned.has(path)) { warned.add(path); console.debug('[browser-server] PC-only call: ' + path) } },
  construct: () => stub('new ' + path),
})
export default stub(${JSON.stringify(name)})`

/** The seed fixtures holding lyrics and Bible text: the library a new PC starts with. */
const LIBRARY_FIXTURES = new Set([FIRST_SONGS, 'default-bibles.json'])

/**
 * `builtInMedia`: how the build's worker reaches the themes' backgrounds
 * and the built-in gallery files (BuiltInMedia); the dev server serves
 * them from the checkout. `shipLibrary`: false leaves the songs and the
 * Bibles out (the desktop and phone builds: only the phone's demo runs a
 * server there), registered without a URL, so the seeds skip them; linked
 * (the phone's), the first songs are the demo's, read from the public web
 * app on the hub (demoSongsBuild.ts), which publishes them.
 */
export function serverInBrowser({
  builtInMedia = 'none',
  shipLibrary = true,
}: {
  builtInMedia?: Exclude<BuiltInMedia, 'serve'>
  shipLibrary?: boolean
} = {}): Plugin {
  let serving = false
  return {
    name: 'church-hub-server-in-browser',
    enforce: 'pre',
    configResolved(config) {
      serving = config.command === 'serve'
    },
    async resolveId(id, importer, options) {
      if (SHIMS[id]) return SHIMS[id]
      if (id === THEME_BACKGROUNDS_MODULE) return THEME_BACKGROUNDS
      if (id === DEFAULT_BACKGROUNDS_MODULE) return DEFAULT_BACKGROUNDS
      if (PACKAGE_SHIMS[id]) {
        return this.resolve(
          PACKAGE_SHIMS[id],
          here('./browserServerBuild.ts'),
          {
            skipSelf: true,
          },
        )
      }
      if (isStubbed(id)) return STUB_PREFIX + id
      if (!id.startsWith('.') || !serverPath(importer)) return null
      const resolved = await this.resolve(id, importer, {
        ...options,
        skipSelf: true,
      })
      if (!resolved) return null
      // Embedded files (`with { type: 'file' }`): the seed fixtures become
      // gzipped assets the guest database is seeded from; others, nothing.
      if (options.attributes?.type === 'file') {
        return `${FIXTURE_PREFIX}${resolved.id}.js`
      }
      return SERVER_FILE_SWAPS[serverPath(resolved.id) ?? ''] ?? null
    },
    load(id) {
      const mode = serving ? 'serve' : builtInMedia
      const emit = (fileName: string, source: Buffer) =>
        this.emitFile({ type: 'asset', fileName, source })
      if (id === THEME_BACKGROUNDS) return themeBackgroundsModule(mode, emit)
      if (id === DEFAULT_BACKGROUNDS)
        return defaultBackgroundsModule(mode, emit)
      if (id.startsWith(STUB_PREFIX)) {
        return {
          code: stubModule(id.slice(STUB_PREFIX.length)),
          syntheticNamedExports: 'default',
        }
      }
      if (!id.startsWith(FIXTURE_PREFIX)) return null
      // The suffix keeps Vite's JSON plugin off it.
      const path = id.slice(FIXTURE_PREFIX.length, -'.js'.length)
      if (!path.endsWith('.json')) return 'export default null'
      const name = path.split('/').pop() as string
      const imports = `import { registerCarriedFixture, registerFixture } from ${JSON.stringify(shim('readFixtureFile.ts'))}\n`
      const register = (fileName: string, url: string) =>
        `registerFixture(${JSON.stringify(fileName)}, ${url})`
      if (!shipLibrary && LIBRARY_FIXTURES.has(name)) {
        // The song library's later part is left out with it.
        const later =
          name === FIRST_SONGS ? `${register(LATER_SONGS, 'null')}\n` : ''
        // The phone's demo seeds the demo's songs from the hub's copy.
        const url =
          name === FIRST_SONGS && mode === 'link'
            ? JSON.stringify(linkedDemoSongsUrl())
            : 'null'
        return `${imports}${later}export default ${register(name, url)}`
      }
      const shipped = (fileName: string, source: string | Buffer) =>
        `import.meta.ROLLUP_FILE_URL_${this.emitFile({
          type: 'asset',
          name: `${fileName}.gz`,
          source: gzipSync(source, { level: 9 }),
        })}`
      if (name !== FIRST_SONGS) {
        const url = serving
          ? JSON.stringify(`/@fs${path}`)
          : shipped(name, readFileSync(path))
        return `${imports}export default ${register(name, url)}`
      }
      // The demo's songs, published on the hub for the phone app's demo.
      if (mode === 'ship') {
        const { fileName, source } = publishedDemoSongs()
        emit(fileName, source)
      }
      // The song library, in its two parts: the first is what seedSongs
      // reads, carried in the script (a start needs it at once).
      const [first, later] = splitSongLibrary(path)
      const laterUrl = serving
        ? JSON.stringify(`/@fs${servedPart(later)}`)
        : shipped(later.name, later.text)
      const carried = `registerCarriedFixture(${JSON.stringify(first.name)}, ${JSON.stringify(first.text)})`
      return `${imports}${register(later.name, laterUrl)}\nexport default ${carried}`
    },
  }
}
