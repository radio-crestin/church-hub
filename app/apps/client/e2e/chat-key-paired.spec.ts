import { newChatKey } from '@church-hub/chat-crypto'
import { expect, test } from '@playwright/test'

import { addChatUser } from './helpers/chat-api'
import {
  deviceChatKeys,
  giveDeviceChatKey,
  pcChatKeys,
} from './helpers/chat-keys'
import { FakeS3 } from './helpers/fake-s3'
import { lanBaseUrl } from './helpers/lan-address'
import { openPairedPhone } from './helpers/paired-phone'
import { SyncService } from './helpers/sync-service'

/**
 * A phone paired before the chat key existed gets it the next time it
 * connects to the PC, through /api/chat/keys (paired devices only), with no
 * new pairing (CH-239). A phone holding a generation the PC lacks (the PC
 * was reinstalled) gives it back when it connects, as history: the PC's
 * own key stays current. The church is on the sync service, so the keys
 * belong to its id. A device revoked elsewhere (an admin's phone, on the
 * sync service) gives the key a new generation too, once the PC notices
 * (CH-267).
 */

const s3 = new FakeS3()
const service = new SyncService()

test.describe
  .serial('chat-key-paired', () => {
    test.setTimeout(120_000)
    let churchId = ''

    test.beforeAll(async ({ request }) => {
      await s3.start()
      await service.start(s3.endpoint, { SYNC_COMPACT_AFTER: '100000' })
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

    test('chat-key-paired: an already paired phone gets the keys when it connects, and gives back the ones the PC lost', async ({
      browser,
      request,
    }) => {
      const created: number[] = []
      try {
        const user = await addChatUser(request, ['chat.use'], created)
        const computer = lanBaseUrl()
        // The app's own page is a secure origin, as tauri://localhost is (here
        // localhost): WebCrypto needs one. It talks to the PC on the Wi-Fi.
        const { phone, app } = await openPairedPhone(browser, {
          token: user.token,
          // Never reached: the phone is on the church Wi-Fi.
          pairing: { relay: 'http://127.0.0.1:9', room: 'unused' },
          computer,
        })

        await test.step('connected, the phone holds every generation, the PC’s current one current', async () => {
          const pc = await pcChatKeys(request)
          expect(pc.churchId).toBe(churchId)
          await expect
            .poll(() => deviceChatKeys(app, pc).catch(() => null))
            .toEqual({ current: pc.current, ids: pc.keys.map((k) => k.id) })
        })

        await test.step('a generation only the phone holds goes back to the PC at its next connection', async () => {
          const before = await pcChatKeys(request)
          const lost = newChatKey()
          await giveDeviceChatKey(app, churchId, lost)
          await app.reload()
          await expect
            .poll(async () => (await pcChatKeys(request)).keys.map((k) => k.id))
            .toEqual([lost.id, ...before.keys.map((k) => k.id)])
          const after = await pcChatKeys(request)
          expect(after.current).toBe(before.current)
          expect(after.keys[0]).toEqual(lost)
          await expect
            .poll(() => deviceChatKeys(app, after).catch(() => null))
            .toEqual({
              current: before.current,
              ids: after.keys.map((k) => k.id),
            })
        })
        await phone.close()
      } finally {
        for (const id of created) await request.delete(`/api/users/${id}`)
      }
    })

    test('chat-key-paired: a device revoked elsewhere gives the chat key a new generation', async ({
      request,
    }) => {
      const created: number[] = []
      try {
        const admin = await addChatUser(request, ['users.edit'], created)
        const member = await addChatUser(request, ['chat.use'], created)
        const name = `E2E revoked elsewhere ${Date.now()}`
        const made = await request.post('/api/access-links', {
          data: { userId: member.id, name },
        })
        expect(made.status()).toBe(201)
        const minted = await request.post('/api/sync/cloud/devices', {
          data: { userId: admin.id, name: 'E2E admin phone' },
        })
        expect(minted.status()).toBe(201)
        const adminToken = (await minted.json()).data.token as string
        const devices = (
          await (await request.get('/api/sync/cloud/devices')).json()
        ).data as { id: string; name: string }[]
        const device = devices.find((one) => one.name === name)
        expect(device).toBeTruthy()
        const before = await pcChatKeys(request)

        // The admin's phone revokes it on the sync service, not on this PC
        const revoked = await fetch(
          `${service.url}/sync/churches/${churchId}/devices/${device?.id}`,
          {
            method: 'DELETE',
            headers: { Authorization: `Bearer ${adminToken}` },
          },
        )
        expect(revoked.status).toBe(200)
        expect((await pcChatKeys(request)).current).toBe(before.current)

        // The PC notices as it lists its access links: the dead one goes
        const links = (await (await request.get('/api/access-links')).json())
          .data as { name: string }[]
        expect(links.some((link) => link.name === name)).toBe(false)
        const after = await pcChatKeys(request)
        expect(after.current).not.toBe(before.current)
        expect(after.keys.map((key) => key.id)).toEqual([
          ...before.keys.map((key) => key.id),
          after.current,
        ])
      } finally {
        for (const id of created) await request.delete(`/api/users/${id}`)
      }
    })
  })
