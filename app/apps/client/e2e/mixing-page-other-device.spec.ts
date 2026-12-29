import { createServer, type Server, type ServerResponse } from 'node:http'
import { expect, test } from '@playwright/test'

import { openAgentSection } from './helpers/agent-pane'
import { setAppLanguage } from './helpers/app-language'
import { freePort } from './helpers/free-port'
import { LAN_HOST, lanBaseUrl } from './helpers/lan-address'
import { createUser, loginToken } from './helpers/mixing-user'
import { openTraffic } from './helpers/open-traffic'

/**
 * A page a program on the computer serves, opened in the Mixer on another
 * device of the church network (CH-443): the frame can't open the
 * computer's address by itself, the app carries it over the encrypted link.
 * Its script and style, what it asks its program and sends it, what the
 * program pushes and its pictures all work, and it reaches nothing else of
 * Church Hub.
 */

const PIXEL = Buffer.from(
  'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg==',
  'base64',
)

const HTML = `<!doctype html><title>Meters</title>
<link rel="stylesheet" href="look.css">
<h1>Meters</h1><p id="read"></p><p id="sent"></p><p id="pushed"></p><p id="outside"></p>
<img id="picture" src="picture.png" alt="picture">
<script src="page.js"></script>`

const SCRIPT = `
const put = (id, text) => { document.getElementById(id).textContent = text }
fetch('api/level?of=kick').then((r) => r.json()).then((d) => put('read', d.said))
fetch('api/set', { method: 'POST', body: 'gain 7' }).then((r) => r.text()).then((t) => put('sent', t))
new EventSource('events').onmessage = (event) => put('pushed', event.data)
fetch('/api/users').then((r) => put('outside', 'got ' + r.status)).catch(() => put('outside', 'refused'))
`

let push: (words: string) => void = () => {}

function startProgram(port: number): Promise<Server> {
  const listeners = new Set<ServerResponse>()
  push = (words) => {
    for (const listener of listeners) listener.write(`data: ${words}\n\n`)
  }
  const server = createServer((req, res) => {
    const answer = (type: string, body: string | Buffer) => {
      res.writeHead(200, { 'Content-Type': type })
      res.end(body)
    }
    if (req.url === '/') return answer('text/html', HTML)
    if (req.url === '/look.css') {
      return answer('text/css', 'h1 { color: rgb(1, 2, 3) }')
    }
    if (req.url === '/page.js') return answer('text/javascript', SCRIPT)
    if (req.url === '/picture.png') return answer('image/png', PIXEL)
    if (req.url === '/api/level?of=kick') {
      return answer('application/json', '{"said":"kick at -12"}')
    }
    if (req.url === '/api/set') {
      let body = ''
      req.on('data', (chunk) => {
        body += chunk
      })
      req.on('end', () => answer('text/plain', `took ${body}`))
      return
    }
    if (req.url === '/events') {
      res.writeHead(200, { 'Content-Type': 'text/event-stream' })
      res.write(': here\n\n')
      listeners.add(res)
      req.on('close', () => listeners.delete(res))
      return
    }
    res.writeHead(404)
    res.end()
  })
  return new Promise((resolve) =>
    server.listen(port, '127.0.0.1', () => resolve(server)),
  )
}

test('a program’s page works in the Mixer on another device, through the encrypted link', async ({
  browser,
  request,
  baseURL,
}) => {
  const port = await freePort()
  const program = await startProgram(port)
  const userId = await createUser(request, [
    'mixing.view',
    'mixing.terminals_watch',
  ])
  const token = await loginToken(baseURL as string, userId)
  const started = await request.post('/api/mixing/tools/page_live_start', {
    data: { title: 'Other device meters', port, pid: process.pid },
  })
  expect(started.ok(), await started.text()).toBe(true)
  const { id } = (await started.json()).data as { id: string }
  const device = await browser.newContext({
    storageState: { cookies: [], origins: [] },
  })
  await device.addCookies([
    { name: 'user_auth', value: token, domain: LAN_HOST, path: '/' },
  ])
  const page = await device.newPage()
  await setAppLanguage(page, 'en')
  const crossed = openTraffic(page)
  try {
    await page.goto(`${lanBaseUrl()}/mixing`)
    await openAgentSection(page, 'pages')
    await page.getByTestId(`mixing-page-row-${id}`).click()
    const frame = page.frameLocator('[data-testid="mixing-page-local-frame"]')
    await expect(frame.locator('#read')).toHaveText('kick at -12')
    await expect(frame.locator('#sent')).toHaveText('took gain 7')
    await expect(frame.locator('h1')).toHaveCSS('color', 'rgb(1, 2, 3)')
    await expect(frame.locator('#picture')).toHaveJSProperty('naturalWidth', 1)
    // Sent until heard: the page may still be opening its stream.
    await expect
      .poll(async () => {
        push('live at -9')
        return frame.locator('#pushed').textContent()
      })
      .toBe('live at -9')
    // Its own program is all it reaches.
    await expect(frame.locator('#outside')).toHaveText('refused')
    expect(crossed.filter((asked) => !asked.endsWith('/api/users'))).toEqual([])
  } finally {
    await device.close()
    await request.post('/api/mixing/tools/page_live_stop', { data: { id } })
    await request.post('/api/mixing/tools/app_page_delete', { data: { id } })
    program.close()
    await request.delete(`/api/users/${userId}`)
  }
})
