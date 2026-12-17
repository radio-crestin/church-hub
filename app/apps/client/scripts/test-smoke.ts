/**
 * The smoke set: the e2e tests tagged @smoke, on one chromium worker and one
 * test server, against the client already built for TEST_PORT.
 *
 *   TEST_PORT=<port> bun run test:smoke [extra playwright args]
 */
import { existsSync } from 'node:fs'
import { fileURLToPath } from 'node:url'

const port = process.env.TEST_PORT
if (!port) {
  throw new Error(
    'TEST_PORT=<port> bun run test:smoke: the port dist/ talks to',
  )
}
if (!existsSync(new URL('../dist/index.html', import.meta.url))) {
  throw new Error(
    `no built client: VITE_API_PORT=${port} VITE_SERVER_PORT=${port} bun run build`,
  )
}

const playwright = Bun.spawnSync(
  [
    'bunx',
    'playwright',
    'test',
    '--grep',
    '@smoke',
    '--project=chromium',
    '--workers=1',
    '--reporter=list',
    ...process.argv.slice(2),
  ],
  {
    cwd: fileURLToPath(new URL('..', import.meta.url)),
    env: { ...process.env, CI: '1', E2E_WORKERS: '1' },
    stdio: ['inherit', 'inherit', 'inherit'],
  },
)
process.exit(playwright.exitCode ?? 1)
