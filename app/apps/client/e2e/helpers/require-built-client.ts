import { existsSync } from 'node:fs'
import { fileURLToPath } from 'node:url'

const CLIENT_INDEX = fileURLToPath(
  new URL('../../dist/index.html', import.meta.url),
)

/**
 * With CI set, Playwright serves apps/client/dist as it is and builds
 * nothing: without a build every page answers "Not Found" and each spec
 * fails on its first locator. Stops the run up front, saying how to build.
 */
export function requireBuiltClient(): void {
  if (!process.env.CI || existsSync(CLIENT_INDEX)) return
  const port = process.env.TEST_PORT ?? '3099'
  throw new Error(
    `No client build in apps/client/dist: with CI set the test servers serve it as built. Build it for this run first: VITE_API_PORT=${port} VITE_SERVER_PORT=${port} bun run build (in apps/client).`,
  )
}
