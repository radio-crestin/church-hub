import { execFileSync } from 'node:child_process'

import { SERVER_PORT } from '../../playwright.config'

/** This worker's test server's process: the one listening on its port. */
export function serverPid(): string {
  return execFileSync(
    'lsof',
    ['-nP', `-iTCP:${SERVER_PORT}`, '-sTCP:LISTEN', '-t'],
    { stdio: 'pipe', timeout: 5000 },
  )
    .toString()
    .trim()
    .split('\n')[0]
}
