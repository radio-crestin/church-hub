import { readFileSync, writeFileSync } from 'node:fs'
import { createServer, type Server } from 'node:http'
import type { AddressInfo } from 'node:net'
import { dirname, join } from 'node:path'
import { gunzipSync } from 'node:zlib'
import {
  type APIRequestContext,
  expect,
  request as playwrightRequest,
  test,
} from '@playwright/test'

import { ExtraServer } from './helpers/extra-server'
import { lanBaseUrl } from './helpers/lan-address'
import { rawRequest } from './helpers/raw-request'

/**
 * The church computer's usage-data choices live in analytics.json next to
 * the database, where the desktop shell reads them too
 * (app/tauri/src/posthog/consent.rs): the installation's switch, and the
 * computer's own answer with its random device id. Only this machine sees or
 * gives the computer's answer, and the server reports nothing before it is
 * yes, nor while the switch is off.
 */

interface ConsentFile {
  enabled: boolean
  installId: string
  computerAnswer?: 'accepted' | 'declined'
  computerDeviceId?: string
}

const UUID = /^[0-9a-f]{8}(-[0-9a-f]{4}){3}-[0-9a-f]{12}$/

async function consentFilePath(request: APIRequestContext): Promise<string> {
  const response = await request.get('/api/database/info')
  expect(response.ok()).toBeTruthy()
  const { path } = (await response.json()).data as { path: string }
  return join(dirname(path), 'analytics.json')
}

const readConsentFile = (path: string) =>
  JSON.parse(readFileSync(path, 'utf8')) as ConsentFile

async function put(
  request: APIRequestContext,
  path: string,
  data: Record<string, boolean>,
) {
  const response = await request.put(path, { data })
  expect(response.ok(), `${path} ${JSON.stringify(data)}`).toBeTruthy()
  return (await response.json()).data
}

test.describe('Usage-data choices on disk', () => {
  test.afterEach(async ({ request }) => {
    // As auth.setup.ts leaves it.
    await put(request, '/api/analytics', { enabled: false })
  })

  test('the installation switch is written to analytics.json', async ({
    request,
  }) => {
    const path = await consentFilePath(request)
    await put(request, '/api/analytics', { enabled: true })
    const { installId } = readConsentFile(path)
    expect(installId).toMatch(UUID)

    await put(request, '/api/analytics', { enabled: false })
    expect(readConsentFile(path)).toMatchObject({ enabled: false, installId })
    await put(request, '/api/analytics', { enabled: true })
    expect(readConsentFile(path)).toMatchObject({ enabled: true, installId })
  })

  test("the computer's answer and device id are written there, for this machine only", async ({
    request,
  }) => {
    const path = await consentFilePath(request)
    // The switch stays off: this server must not report to the real PostHog.
    await put(request, '/api/analytics', { enabled: false })
    const accepted = await put(request, '/api/analytics/computer', {
      accepted: true,
    })
    const { computerDeviceId } = readConsentFile(path)
    expect(computerDeviceId).toMatch(UUID)
    expect(readConsentFile(path).computerAnswer).toBe('accepted')
    expect(accepted.computer).toEqual({
      answer: 'accepted',
      deviceId: computerDeviceId,
    })

    // A no deletes the id at once; a later yes makes a new one.
    await put(request, '/api/analytics/computer', { accepted: false })
    const declined = readConsentFile(path)
    expect(declined.computerAnswer).toBe('declined')
    expect(declined).not.toHaveProperty('computerDeviceId')
    const local = (await (await request.get('/api/analytics')).json()).data
    expect(local.computer).toEqual({ answer: 'declined', deviceId: null })
    const again = await put(request, '/api/analytics/computer', {
      accepted: true,
    })
    expect(again.computer.deviceId).toMatch(UUID)
    expect(again.computer.deviceId).not.toBe(computerDeviceId)
    await put(request, '/api/analytics/computer', { accepted: false })

    // A device on the network neither sees nor gives the computer's answer.
    const remote = await rawRequest(lanBaseUrl(), '/api/analytics')
    expect(JSON.parse(remote.body).data).toEqual({
      enabled: local.enabled,
      installId: local.installId,
    })
    const remoteAnswer = await rawRequest(
      lanBaseUrl(),
      '/api/analytics/computer',
      {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ accepted: true }),
      },
    )
    expect(remoteAnswer.status).toBe(401)
    expect(readConsentFile(path).computerAnswer).toBe('declined')
  })
})

interface CapturedEvent {
  event: string
  distinct_id?: string
  properties: Record<string, unknown>
}

/** Stands in for PostHog's host and keeps every event the server sends. */
async function startPostHogStandIn() {
  const events: CapturedEvent[] = []
  const server: Server = createServer((req, res) => {
    const chunks: Buffer[] = []
    req.on('data', (chunk: Buffer) => chunks.push(chunk))
    req.on('end', () => {
      const raw = Buffer.concat(chunks)
      const body =
        req.headers['content-encoding'] === 'gzip' ? gunzipSync(raw) : raw
      if (body.length > 0) {
        const parsed = JSON.parse(body.toString('utf8'))
        events.push(...((parsed.batch ?? [parsed]) as CapturedEvent[]))
      }
      res.writeHead(200, { 'Content-Type': 'application/json' })
      res.end('{"status":1}')
    })
  })
  await new Promise<void>((resolve) => server.listen(0, '127.0.0.1', resolve))
  const { port } = server.address() as AddressInfo
  return {
    url: `http://127.0.0.1:${port}`,
    events,
    close: () => new Promise((resolve) => server.close(resolve)),
  }
}

test.describe("The computer's server", () => {
  test.describe.configure({ mode: 'serial', timeout: 600_000 })

  /** Long enough for the boot heartbeat (app_started) to have gone. */
  const SETTLE_MS = 4000
  const CLIENT_ERROR = 'E2E error a declined device posted'

  test('reports nothing before the computer accepts, and only under its id while the switch is on', async () => {
    const standIn = await startPostHogStandIn()
    const server = new ExtraServer()
    const configPath = join(server.dataDir, 'analytics.json')
    const boot = async (config?: ConsentFile) => {
      await server.stop()
      if (config) writeFileSync(configPath, JSON.stringify(config))
      await server.start({ VITE_PUBLIC_POSTHOG_HOST: standIn.url })
    }
    try {
      await boot()
      await new Promise((resolve) => setTimeout(resolve, SETTLE_MS))
      expect(standIn.events).toEqual([])
      const { installId } = JSON.parse(readFileSync(configPath, 'utf8'))

      const accepted: ConsentFile = {
        enabled: true,
        installId,
        computerAnswer: 'accepted',
        computerDeviceId: 'computer-device-1',
      }
      await boot(accepted)
      await expect
        .poll(() => standIn.events.map(({ event }) => event), {
          timeout: 20_000,
        })
        .toContain('app_started')
      for (const { distinct_id, properties } of standIn.events) {
        expect(distinct_id).toBe('computer-device-1')
        expect(properties).toMatchObject({
          component: 'server',
          install_id: installId,
          $ip: null,
          $geoip_disable: true,
          $process_person_profile: false,
        })
      }

      // A device's error posted for the local log never goes on to PostHog
      // under the computer's answer: only the device's own SDK sends it.
      const api = await playwrightRequest.newContext({
        baseURL: server.baseURL,
      })
      const posted = await api.post('/api/client-errors', {
        data: { errors: [{ message: CLIENT_ERROR, source: 'e2e' }] },
      })
      expect(posted.ok()).toBeTruthy()
      await api.dispose()
      await new Promise((resolve) => setTimeout(resolve, SETTLE_MS))
      expect(JSON.stringify(standIn.events)).not.toContain(CLIENT_ERROR)

      standIn.events.length = 0
      await boot({ ...accepted, enabled: false })
      await new Promise((resolve) => setTimeout(resolve, SETTLE_MS))
      expect(standIn.events).toEqual([])
    } finally {
      await server.dispose()
      await standIn.close()
    }
  })

  test('an unreadable analytics.json means no answer and the switch off, not a failed boot', async () => {
    const standIn = await startPostHogStandIn()
    const server = new ExtraServer()
    const configPath = join(server.dataDir, 'analytics.json')
    writeFileSync(configPath, '{ "enabled": tr')
    try {
      await server.start({ VITE_PUBLIC_POSTHOG_HOST: standIn.url })
      const api = await playwrightRequest.newContext({
        baseURL: server.baseURL,
      })
      const { data } = await (await api.get('/api/analytics')).json()
      await api.dispose()
      expect(data).toMatchObject({
        enabled: false,
        computer: { answer: null, deviceId: null },
      })
      expect(readFileSync(configPath, 'utf8')).toContain(data.installId)
      await new Promise((resolve) => setTimeout(resolve, SETTLE_MS))
      expect(standIn.events).toEqual([])
    } finally {
      await server.dispose()
      await standIn.close()
    }
  })
})
