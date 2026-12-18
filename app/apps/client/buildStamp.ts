import type { Plugin } from 'vite'

/** What the e2e run checks a client build against (e2e/helpers/require-built-client.ts). */
export const BUILD_STAMP_FILE = 'build-stamp.json'

/**
 * Writes build-stamp.json into the build: the server port it bakes in
 * (VITE_SERVER_PORT / VITE_API_PORT, '' when none), so an e2e run refuses a
 * build made for another task's port.
 */
export function buildStamp(): Plugin {
  return {
    name: 'church-hub-build-stamp',
    apply: 'build',
    generateBundle() {
      const serverPort =
        process.env.VITE_SERVER_PORT || process.env.VITE_API_PORT || ''
      this.emitFile({
        type: 'asset',
        fileName: BUILD_STAMP_FILE,
        source: JSON.stringify({ serverPort }),
      })
    },
  }
}
