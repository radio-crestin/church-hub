import { writeFileSync } from 'node:fs'
import { join } from 'node:path'
import { fileURLToPath } from 'node:url'
import { expect, test } from '@playwright/test'

import { ExtraServer } from './helpers/extra-server'

/**
 * On a computer busy with heavy work, what a page asks for or saves waits
 * its turn in the server's line. It may come late, never fail: Bun closes a
 * connection that sends nothing for 10 s, also one that only waits.
 */

const server = new ExtraServer()

test.afterAll(() => server.dispose())

test('a request that waits over ten seconds for its turn is answered, and a save is saved', async () => {
  const longLine = join(server.dataDir, 'long-line')
  await server.start(
    { LONG_LINE_FILE: longLine },
    {
      preload: fileURLToPath(
        new URL('./helpers/long-line.preload.ts', import.meta.url),
      ),
    },
  )
  const api = await server.adminRequest()
  writeFileSync(longLine, '')
  await expect.poll(() => server.log).toContain('[long-line] begins')

  const asked = performance.now()
  const [read, saved, left] = await Promise.all([
    api.get('/api/heavy-jobs'),
    api.post('/api/categories', { data: { name: 'Saved late' } }),
    // A page closed before its turn came.
    api.get('/api/heavy-jobs', { timeout: 2_000 }).catch(() => 'left'),
  ])
  expect(read.ok(), await read.text()).toBe(true)
  expect(saved.ok(), await saved.text()).toBe(true)
  expect(performance.now() - asked, 'they did wait').toBeGreaterThan(10_000)
  const categories = await (await api.get('/api/categories')).json()
  expect(
    categories.data.filter((c: { name: string }) => c.name === 'Saved late'),
  ).toHaveLength(1)
  expect(left).toBe('left')
  expect(server.log).not.toMatch(/SERVER ERROR|FATAL/)
  await api.dispose()
})
