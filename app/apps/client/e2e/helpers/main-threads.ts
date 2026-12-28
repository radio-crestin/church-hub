import { readFileSync } from 'node:fs'
import type { Page } from '@playwright/test'

import { serverPid } from './server-pid'

/**
 * Readers of the CPU time, in ms, that the test server's thread and the
 * browser's page threads have used. Linux only (/proc): none elsewhere.
 */
export async function mainThreadsOf(page: Page): Promise<(() => number)[]> {
  if (process.platform !== 'linux') return []
  const cdp = await page.context().browser()!.newBrowserCDPSession()
  const { processInfo } = await cdp.send('SystemInfo.getProcessInfo')
  await cdp.detach()
  const pages = processInfo.filter(({ type }) => type === 'renderer')
  return [Number(serverPid()), ...pages.map(({ id }) => id)].map((pid) => {
    let ms = 0
    return () => {
      try {
        // Its first number: ns on a processor.
        const stat = readFileSync(`/proc/${pid}/task/${pid}/schedstat`, 'utf8')
        ms = Number(stat.split(' ')[0]) / 1e6
      } catch {
        // The browser ended this process: it works no more.
      }
      return ms
    }
  })
}
