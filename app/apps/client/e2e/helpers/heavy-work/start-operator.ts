import { once } from 'node:events'
import { fileURLToPath } from 'node:url'
import type { APIRequestContext } from '@playwright/test'

import { cookieOf } from './cookie-of'
import type { OperatorReport } from './types'
import type { ExtraServer } from '../extra-server'
import { spawnTracked } from '../spawn-tracked'

const OPERATOR = fileURLToPath(new URL('operator.process.ts', import.meta.url))

/** Someone who changes the song's slides until `stop`, which answers how that went. */
export async function startOperator(
  server: Pick<ExtraServer, 'baseURL' | 'log'>,
  api: APIRequestContext,
  songId: number,
): Promise<{ stop: () => Promise<OperatorReport> }> {
  const logged = server.log.length
  const child = spawnTracked(
    process.platform === 'win32' ? 'bun.exe' : 'bun',
    ['run', OPERATOR],
    {
      env: {
        ...process.env,
        OPERATOR_URL: server.baseURL,
        OPERATOR_COOKIE: await cookieOf(api),
        OPERATOR_SONG: String(songId),
      },
      stdio: ['pipe', 'pipe', 'inherit'],
    },
  )
  let output = ''
  child.stdout?.on('data', (chunk: Buffer) => {
    output += chunk.toString()
  })
  const exited = once(child, 'exit')
  while (!output.includes('ready\n')) {
    await Promise.race([once(child.stdout!, 'data'), exited])
    if (child.exitCode !== null) throw new Error('the operator did not start')
  }
  return {
    stop: async () => {
      child.stdin?.end('stop\n')
      await exited
      const report = JSON.parse(output.split('ready\n')[1] ?? '')
      const held = server.log
        .slice(logged)
        .split('\n')
        .filter((line) => /The server was held for|wrote for/.test(line))
      return { ...report, held } as OperatorReport
    },
  }
}
