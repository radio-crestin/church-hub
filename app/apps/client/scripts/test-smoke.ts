/**
 * The smoke set: the e2e tests tagged @smoke, the app's main flows, on one
 * chromium worker and one test server, against the client built once
 * (test-run/ensureBuild.ts).
 *
 *   bun run test:smoke [extra playwright args]
 *
 * Ports: TEST_PORT, else the task's own block.
 */

import { ensureBuild } from './test-run/ensureBuild'
import { runPlaywright } from './test-run/runPlaywright'
import { testPort } from '../e2e/helpers/test-port'

ensureBuild('client')
const code = runPlaywright({
  args: ['--grep', '@smoke', '--project=chromium', ...process.argv.slice(2)],
  workers: 1,
  retries: 0,
  testPort: testPort(),
})
process.exit(code)
