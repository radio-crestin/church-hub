import { execSync } from 'child_process'
import { fileURLToPath } from 'url'
import tailwindcss from '@tailwindcss/vite'
import { tanstackRouter } from '@tanstack/router-plugin/vite'
import viteReact from '@vitejs/plugin-react'
import type { Plugin } from 'vite'
import { defineConfig, loadEnv } from 'vite'
import viteTsConfigPaths from 'vite-tsconfig-paths'

import { appChunks } from './appChunks'
import { serverInBrowser } from './browserServerBuild'
import { buildStamp } from './buildStamp'
import { isPhoneAppBuild } from './phoneAppBuild'
import {
  isPublicAppBuild,
  publicAppBase,
  publicAppPlugins,
  securityPolicyInHashes,
} from './publicAppBuild'
import { reloadInImportLoop } from './reloadInImportLoop'
import tauriConf from '../../tauri/tauri.conf.json'

const host = process.env.TAURI_DEV_HOST

// Vite dev server port - configurable via VITE_DEV_PORT env var
// Default: 8086, but can be changed for worktrees to avoid port conflicts
const VITE_PORT = Number.parseInt(process.env['VITE_DEV_PORT'] ?? '8086', 10)

/**
 * Kill any process using a specific port.
 * Called synchronously before Vite starts to prevent "Port is already in use" errors.
 */
function killPortProcess(port: number): void {
  // Get our own PID to avoid killing ourselves or parent processes
  const currentPid = process.pid
  const parentPid = process.ppid

  try {
    // Find PID using the port (Windows) - only LISTENING state
    const result = execSync(
      `netstat -ano | findstr :${port} | findstr LISTENING`,
      {
        encoding: 'utf-8',
        stdio: ['pipe', 'pipe', 'pipe'],
      },
    )
    const lines = result.trim().split('\n')
    const pids = new Set<string>()
    for (const line of lines) {
      // Parse: TCP 0.0.0.0:8086 0.0.0.0:0 LISTENING 1234
      const parts = line.trim().split(/\s+/)
      // Verify this is actually our port (not just containing the number)
      const localAddress = parts[1]
      if (!localAddress?.endsWith(`:${port}`)) {
        continue
      }
      const pid = parts[parts.length - 1]
      if (pid && /^\d+$/.test(pid)) {
        const pidNum = Number.parseInt(pid, 10)
        // Don't kill ourselves or our parent
        if (pidNum !== currentPid && pidNum !== parentPid) {
          pids.add(pid)
        }
      }
    }
    for (const pid of pids) {
      // biome-ignore lint/suspicious/noConsole: vite config logging
      console.log(`[vite] Killing stale process ${pid} on port ${port}`)
      try {
        execSync(`powershell -Command "Stop-Process -Id ${pid} -Force"`, {
          stdio: 'ignore',
        })
      } catch {
        // Process may have already exited
      }
    }
  } catch {
    // No process found on port, which is fine
  }
}

// Kill any stale process on the Vite port before Vite starts
killPortProcess(VITE_PORT)

/**
 * Plugin to handle socket errors gracefully in development.
 * Prevents crashes from ECONNRESET errors when proxied connections are closed.
 */
function socketErrorHandler(): Plugin {
  return {
    name: 'socket-error-handler',
    configureServer(server) {
      server.httpServer?.on('connection', (socket) => {
        socket.on('error', (err: NodeJS.ErrnoException) => {
          // Ignore common socket errors that occur when clients disconnect
          if (err.code === 'ECONNRESET' || err.code === 'EPIPE') {
            return
          }
          // biome-ignore lint/suspicious/noConsole: vite config logging
          console.error('[vite] Socket error:', err.message)
        })
      })
    },
  }
}

/** How this build's browser server reaches the built-in media (BuiltInMedia). */
function builtInMediaOfBuild() {
  if (isPublicAppBuild) return 'ship'
  return isPhoneAppBuild ? 'link' : 'none'
}

/**
 * Whether the browser server carries the songs and Bibles: in the public
 * build and on the dev server, not in the desktop and phone builds.
 */
function shipsLibrary(command: 'build' | 'serve') {
  return isPublicAppBuild || (command === 'serve' && !isPhoneAppBuild)
}

const config = defineConfig(({ command, mode }) => {
  // Load env from app/ directory (two levels up from apps/client)
  const env = loadEnv(mode, '../../', ['VITE_'])

  // Merge with process.env so VITE_ vars are available
  Object.assign(process.env, env)
  // index.html reads it (%VITE_THEME_FOLLOWS_DEVICE%): defined in every build.
  process.env.VITE_THEME_FOLLOWS_DEVICE =
    isPhoneAppBuild || isPublicAppBuild ? '1' : ''

  return {
    plugins: [
      socketErrorHandler(),
      viteTsConfigPaths({
        projects: ['./tsconfig.json'],
      }),
      tanstackRouter({
        routeFileIgnorePattern: '(^[A-Z].*)',
        // Each route's component loads with its route, not with the router.
        autoCodeSplitting: true,
      }),
      tailwindcss(),
      viteReact(),
      reloadInImportLoop(),
      buildStamp(),
      ...(isPublicAppBuild ? publicAppPlugins() : []),
    ],
    ...(isPublicAppBuild && { base: publicAppBase }),
    build: {
      ...(isPublicAppBuild && { outDir: 'dist-public', emptyOutDir: true }),
      rollupOptions: {
        output: {
          manualChunks: appChunks(),
          // Only the modules appChunks names: their imports stay where
          // Rollup puts them, so the web app's own pages load no group.
          onlyExplicitManualChunks: true,
        },
      },
    },
    // Vite options tailored for Tauri development and only applied in `tauri dev` or `tauri build`
    // 1. prevent Vite from obscuring rust errors
    clearScreen: false,
    // 2. tauri expects a fixed port, fail if that port is not available
    server: {
      port: VITE_PORT,
      strictPort: true,
      host: host || '0.0.0.0',
      allowedHosts: ['churchhub-dev.radiocrestin.ro'],
      // Always configure HMR to connect directly to Vite's port
      // This is needed because the app is accessed via the server port (proxy)
      hmr: {
        protocol: 'ws',
        host: host || 'localhost',
        port: VITE_PORT,
      },
      watch: {
        ignored: ['**/src-tauri/**'],
      },
      // Pre-transform entry files when server starts for faster first load
      warmup: {
        clientFiles: ['./src/router.tsx', './index.html'],
      },
    },
    resolve: {
      alias: {
        '~': fileURLToPath(new URL('./src', import.meta.url)),
      },
    },
    // The browser server (features/browser-server): the server's own code
    // in a module worker, on sqlite-wasm.
    worker: {
      format: 'es',
      plugins: () => [
        serverInBrowser({
          builtInMedia: builtInMediaOfBuild(),
          shipLibrary: shipsLibrary(command),
        }),
        ...(isPublicAppBuild ? [securityPolicyInHashes()] : []),
      ],
    },
    // Pre-bundle heavy dependencies for faster dev startup
    optimizeDeps: {
      // sqlite-wasm finds its .wasm next to its own module.
      exclude: ['@sqlite.org/sqlite-wasm'],
      include: [
        'react',
        'react-dom',
        'react-dom/client',
        '@tanstack/react-router',
        '@tanstack/react-query',
        '@tauri-apps/api',
        '@tauri-apps/api/core',
        '@tauri-apps/plugin-dialog',
        '@tauri-apps/plugin-fs',
        '@tauri-apps/plugin-global-shortcut',
        '@tauri-apps/plugin-http',
        '@tauri-apps/plugin-opener',
        '@tauri-apps/plugin-shell',
        '@dnd-kit/core',
        '@dnd-kit/sortable',
        '@dnd-kit/utilities',
        '@tiptap/react',
        '@tiptap/core',
        '@tiptap/starter-kit',
        'i18next',
        'react-i18next',
        'i18next-browser-languagedetector',
        'lucide-react',
        'zod',
        'jszip',
        'qrcode',
        // PostHog (postHogModule.ts): if we don't pre-bundle it Vite
        // discovers it on first import and triggers a mid-boot reload that
        // ends up loading React twice — which crashes TanStackRouterDevtools
        // with "dispatcher.useContext is null".
        'posthog-js/dist/module.slim.js',
        'posthog-js/dist/extension-bundles.js',
      ],
    },
    // See `src/router.tsx` file to assign these defined values to window.
    define: {
      __appVersion: JSON.stringify(tauriConf.version),
      __envMode: JSON.stringify(mode),
    },
  }
})

export default config
