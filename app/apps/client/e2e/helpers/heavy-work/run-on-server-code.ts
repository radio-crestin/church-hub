import { execFile } from 'node:child_process'
import { dirname, join } from 'node:path'
import { fileURLToPath } from 'node:url'
import { promisify } from 'node:util'

import { makeTempDir, removeTempDir } from '../temp-dir'

const SERVER = join(
  dirname(fileURLToPath(import.meta.url)),
  '../../../../server/src',
).replaceAll('\\', '/')
const LIMIT_MS = 90_000

/**
 * Runs `code` in a process of its own with the server's modules and a new
 * database, for what happens between two moments no request can hit. It has
 * `load(path)`, `db`, `heavy` (runHeavyJob.ts), and answers with `answer(…)`.
 */
export async function runOnServerCode(
  code: string,
  env: Record<string, string> = {},
): Promise<unknown> {
  const folder = makeTempDir('church-hub-server-code-')
  try {
    const { stdout } = await promisify(execFile)(
      'bun',
      [
        '-e',
        // Ends by itself too: a test run that was killed stops nothing.
        `setTimeout(() => process.exit(1), ${LIMIT_MS}).unref()
        const load = (path) => import('${SERVER}/' + path)
        const { getRawDatabase, initializeDatabase } = await load('db/index.ts')
        const heavy = await load('service/heavy-work/runHeavyJob.ts')
        await initializeDatabase()
        const db = getRawDatabase()
        const isAlive = (pid) => { try { process.kill(pid, 0); return true } catch { return false } }
        const answer = (value) => { console.log('\\nANSWER ' + JSON.stringify(value)); process.exit(0) }
        ${code}`,
      ],
      {
        env: {
          ...process.env,
          CHURCH_HUB_DATA_DIR: folder,
          DATABASE_PATH: join(folder, 'app.db'),
          ...env,
        },
        timeout: LIMIT_MS,
        maxBuffer: 64 * 1024 * 1024,
      },
    )
    const answer = /^ANSWER (.*)$/m.exec(stdout)?.[1]
    if (!answer) throw new Error(`No answer:\n${stdout.slice(-2000)}`)
    return JSON.parse(answer)
  } finally {
    removeTempDir(folder)
  }
}
