import { type APIRequestContext, expect, test } from '@playwright/test'

import { FakeS3 } from './helpers/fake-s3'
import { rawRequest } from './helpers/raw-request'
import { SyncService } from './helpers/sync-service'

/**
 * A joined phone's device revoked in the cloud (by another device, not from
 * this computer): every session it holds here ends at the next check with
 * the sync service, also one opened from the computer's recent check of it,
 * and it can't sign in again.
 */

const s3 = new FakeS3()
const service = new SyncService()

interface MintedDevice {
  deviceId: string
  token: string
}

async function mintDevice(
  request: APIRequestContext,
  permissions: string[],
): Promise<MintedDevice> {
  const user = await request.post('/api/users', {
    data: { name: `E2E Device ${Date.now()}`, permissions },
  })
  const userId = (await user.json()).data.user.id as number
  const minted = await request.post('/api/sync/cloud/devices', {
    data: { userId, name: 'E2E phone' },
  })
  expect(minted.status()).toBe(201)
  return (await minted.json()).data as MintedDevice
}

/** A phone signing in with its device token: its session token, or the status. */
async function deviceLogin(baseURL: string, token: string) {
  const response = await rawRequest(baseURL, '/api/auth/device-login', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ token }),
  })
  const session =
    response.status === 200
      ? (JSON.parse(response.body) as { token: string }).token
      : null
  return { status: response.status, session }
}

/** Whether a session token still signs anyone in. */
async function signsIn(baseURL: string, session: string) {
  const me = await rawRequest(baseURL, '/api/auth/me', {
    headers: { 'X-User-Auth': session },
  })
  return (JSON.parse(me.body) as { data: unknown }).data !== null
}

test.describe
  .serial('A device revoked in the cloud', () => {
    test.setTimeout(120_000)

    let churchId = ''

    test.beforeAll(async ({ request }) => {
      await s3.start()
      await service.start(s3.endpoint)
      const connected = await request.post('/api/sync/cloud', {
        data: { serviceUrl: service.url },
      })
      expect(connected.status()).toBe(200)
      churchId = (await connected.json()).data.churchId
    })

    test.afterAll(async ({ request }) => {
      await request.delete('/api/sync/cloud')
      await service.dispose()
      await s3.stop()
    })

    test('ends all its sessions at the next check, one opened after the revoke too, and can’t sign in again', async ({
      request,
      baseURL,
    }) => {
      const base = baseURL ?? ''
      const admin = await mintDevice(request, ['users.edit'])
      const phone = await mintDevice(request, ['songs.view'])

      const first = await deviceLogin(base, phone.token)
      expect(first.status).toBe(200)
      const checkedAt = Date.now()

      // Revoked by another device, straight on the sync service.
      await expect
        .poll(
          async () =>
            (
              await fetch(
                `${service.url}/sync/churches/${churchId}/devices/${phone.deviceId}`,
                {
                  method: 'DELETE',
                  headers: { Authorization: `Bearer ${admin.token}` },
                },
              )
            ).status,
          { timeout: 20_000 },
        )
        .toBe(200)

      // Moments later the phone signs in again from the computer's recent
      // check of it; that session lives no longer than the first.
      await new Promise((resolve) =>
        setTimeout(resolve, Math.max(0, checkedAt + 15_000 - Date.now())),
      )
      const second = await deviceLogin(base, phone.token)
      const sessions = [first.session, second.session].filter(
        (session): session is string => session !== null,
      )

      await expect
        .poll(async () => signsIn(base, first.session ?? ''), {
          timeout: 45_000,
          intervals: [1_000],
        })
        .toBe(false)
      // Every session ends with the first, not 30 s after it was opened.
      await expect
        .poll(
          async () =>
            (await Promise.all(sessions.map((s) => signsIn(base, s)))).some(
              Boolean,
            ),
          { timeout: 5_000, intervals: [500] },
        )
        .toBe(false)

      expect((await deviceLogin(base, phone.token)).status).toBe(401)
    })
  })
