import { writeFileSync } from 'node:fs'
import { createServer, type Server } from 'node:http'
import type { AddressInfo } from 'node:net'
import { join } from 'node:path'
import { fileURLToPath } from 'node:url'
import { expect, test } from '@playwright/test'

import { ExtraServer } from './helpers/extra-server'

/**
 * On a computer busy with heavy work, what a page asks for or saves waits
 * its turn in the server's line. It may come late, never fail: Bun closes a
 * connection that sends nothing for 10 s, also one that only waits.
 */

/** The backend at its slowest: a church's internet takes this long for a large picture. */
const SLOW_BACKEND_MS = 13_000

const server = new ExtraServer()
let backend: Server | undefined
let longLine = ''

test.describe.configure({ mode: 'serial' })

test.beforeAll(async () => {
  backend = createServer((req, res) => {
    req.resume()
    setTimeout(() => {
      res.setHeader('Content-Type', 'application/json')
      res.end(JSON.stringify({ sent: true }))
    }, SLOW_BACKEND_MS)
  })
  await new Promise<void>((done) => backend!.listen(0, '127.0.0.1', done))
  longLine = join(server.dataDir, 'long-line')
  await server.start(
    {
      LONG_LINE_FILE: longLine,
      CHURCH_HUB_BACKEND_URL: `http://127.0.0.1:${(backend.address() as AddressInfo).port}`,
    },
    {
      preload: fileURLToPath(
        new URL('./helpers/long-line.preload.ts', import.meta.url),
      ),
    },
  )
})

test.afterAll(async () => {
  await server.dispose()
  backend?.closeAllConnections()
  backend?.close()
})

test('something sent that takes over ten seconds to save or send on is answered', async () => {
  const api = await server.adminRequest()
  const sent = await api.post('/api/feedback', { data: { text: 'Slow' } })
  expect(sent.ok(), await sent.text()).toBe(true)
  expect(await sent.json()).toEqual({ sent: true })
  await api.dispose()
})

test('a request that waits over ten seconds for its turn is answered, and a save is saved', async () => {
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
