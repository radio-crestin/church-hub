import { expect, type Page, test } from '@playwright/test'

import { openPairedPhone } from './helpers/paired-phone'
import { startSignalingRelay } from './helpers/signaling-relay'

/**
 * Terminals from another device (CH-282): a phone away from the church
 * reaches the computer over the remote-access tunnel, where a terminal's
 * output is binary frames. With "Terminals from other devices" off (the
 * default) it gets neither the list nor a ticket; turned on, it watches the
 * output through the tunnel; turned off again, it is let go at once.
 */

test.use({
  launchOptions: { args: ['--disable-features=WebRtcHideLocalIpsWithMdns'] },
})

/** The computer's address on the church Wi-Fi, out of reach from here. */
const UNREACHABLE_COMPUTER = 'http://127.0.0.1:9'

let stopRelay: () => Promise<void>
test.beforeAll(async () => {
  stopRelay = await startSignalingRelay()
})
test.afterAll(() => stopRelay())

async function otherDevices(page: Page, on: boolean) {
  const res = await page.request.put('/api/mixing/terminals/settings', {
    data: { otherDevices: on },
  })
  expect(res.status(), await res.text()).toBe(200)
}

/**
 * Types a line into a terminal from this computer, as its administrator, and
 * leaves once the shell printed `answer` (the terminal runs on).
 */
async function typeLocally(
  page: Page,
  baseURL: string,
  id: string,
  line: string,
  answer: string,
) {
  const res = await page.request.post(`/api/mixing/terminals/${id}/ticket`)
  const { ticket } = (await res.json()).data as { ticket: string }
  const socket = new WebSocket(
    `${baseURL.replace(/^http/, 'ws')}/ws/terminal?ticket=${ticket}`,
  )
  await new Promise<void>((resolve, reject) => {
    socket.onopen = () => resolve()
    socket.onerror = () => reject(new Error('The local viewer was refused'))
  })
  // Output comes as binary frames, notices as text.
  let output = ''
  socket.binaryType = 'arraybuffer'
  socket.onmessage = ({ data }) => {
    if (data instanceof ArrayBuffer) output += Buffer.from(data).toString()
  }
  socket.send(JSON.stringify({ t: 'input', data: `${line}\r` }))
  await expect.poll(() => output, { timeout: 15_000 }).toContain(answer)
  socket.close()
}

test('a phone over the tunnel watches a terminal only while other devices are allowed', async ({
  page,
  browser,
  baseURL,
}) => {
  const remote = await page.request.put('/api/remote-access', {
    data: { enabled: true },
  })
  const room = (await remote.json()).data as { secret: string; relay: string }
  const user = await page.request.post('/api/users', {
    data: {
      name: `Terminal phone ${Date.now()}`,
      permissions: ['mixing.view', 'mixing.terminals_watch'],
    },
  })
  const { data } = await user.json()
  const started = await page.request.post('/api/mixing/terminals', {
    data: { agent: 'shell', cols: 80, rows: 24 },
  })
  expect(started.status()).toBe(201)
  const id = (await started.json()).data.id as string
  try {
    await otherDevices(page, false)
    await typeLocally(
      page,
      baseURL as string,
      id,
      'echo tunnel-$((6*7))',
      'tunnel-42',
    )

    const { phone, app } = await openPairedPhone(browser, {
      token: data.token as string,
      pairing: { relay: room.relay, room: room.secret },
      computer: UNREACHABLE_COMPUTER,
    })
    // null until the tunnel is up (the computer's own address is out of reach).
    const status = (method: string, path: string) =>
      app
        .evaluate(
          async ([computer, method, path]) =>
            (await fetch(`${computer}${path}`, { method })).status,
          [UNREACHABLE_COMPUTER, method, path] as const,
        )
        .catch(() => null)

    // Off, by an administrator here: the phone, signed in through the tunnel, gets nothing.
    await expect
      .poll(() => status('GET', '/api/mixing/terminals'), { timeout: 30_000 })
      .toBe(403)
    expect(await status('POST', `/api/mixing/terminals/${id}/ticket`)).toBe(403)

    // On: it watches, and the output's binary frames come through the tunnel.
    await otherDevices(page, true)
    const seen = await app.evaluate(
      async ([computer, id]) => {
        const res = await fetch(
          `${computer}/api/mixing/terminals/${id}/ticket`,
          { method: 'POST' },
        )
        const { ticket, canInput } = (await res.json()).data
        const url = `${computer.replace(/^http/, 'ws')}/ws/terminal?ticket=${ticket}`
        const socket = new WebSocket(url)
        socket.binaryType = 'arraybuffer'
        ;(window as unknown as { terminalSocket: WebSocket }).terminalSocket =
          socket
        const decoder = new TextDecoder()
        let text = ''
        return new Promise<{ canInput: boolean; text: string }>((resolve) => {
          socket.onmessage = (event) => {
            if (typeof event.data === 'string') return
            text += decoder.decode(event.data as ArrayBuffer, { stream: true })
            if (text.includes('tunnel-42')) resolve({ canInput, text })
          }
          setTimeout(() => resolve({ canInput, text }), 20_000)
        })
      },
      [UNREACHABLE_COMPUTER, id] as const,
    )
    expect(seen.canInput).toBe(false)
    expect(seen.text).toContain('tunnel-42')

    // Off again: the phone's viewer is let go at once.
    const closed = app.evaluate(
      () =>
        new Promise<boolean>((resolve) => {
          const socket = (window as unknown as { terminalSocket: WebSocket })
            .terminalSocket
          if (socket.readyState === WebSocket.CLOSED) resolve(true)
          socket.addEventListener('close', () => resolve(true))
          setTimeout(() => resolve(false), 10_000)
        }),
    )
    await otherDevices(page, false)
    expect(await closed).toBe(true)
    await phone.close()
  } finally {
    await otherDevices(page, false)
    await page.request.delete(`/api/mixing/terminals/${id}`)
    await page.request.put('/api/remote-access', { data: { enabled: false } })
    await page.request.delete(`/api/users/${data.user.id}`)
  }
})
