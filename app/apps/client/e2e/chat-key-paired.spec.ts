import {
  importChatKey,
  newChatKey,
  sealCloudChatEntry,
} from '@church-hub/chat-crypto'
import { expect, test } from '@playwright/test'

import { addChatUser } from './helpers/chat-api'
import {
  deviceChatKeys,
  giveDeviceChatKey,
  heldChatKeyIds,
  pcChatKeys,
} from './helpers/chat-keys'
import { FakeS3 } from './helpers/fake-s3'
import { openPairedPhone } from './helpers/paired-phone'
import { SyncService } from './helpers/sync-service'

/**
 * A phone paired before the chat key existed gets it the next time it
 * connects to the PC, through /api/chat/keys (paired devices only), with no
 * new pairing (CH-239). A phone holding a generation the PC lacks (the PC
 * was reinstalled) gives it back when it connects, as history: the PC's
 * own key stays current. The PC takes only a generation that opens a
 * message of the church's log; the phone gives back nothing to, and takes
 * no key from, a server holding none of its own until the user says so
 * (CH-269). The church is on the sync service, so the keys
 * belong to its id. A device revoked elsewhere (an admin's phone, on the
 * sync service) gives the key a new generation too, once the PC notices:
 * at its next sync, as the church's read path moved (CH-269), or as it
 * lists its access links (CH-267).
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
      baseURL,
    }) => {
      const created: number[] = []
      try {
        const user = await addChatUser(request, ['chat.use'], created)
        // Its own computer's address: the test answers for the PC below, which
        // it can't inside the church network's encrypted link.
        const computer = baseURL as string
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

        await test.step('a generation only the phone holds goes back to the PC, once it opens a message of the church’s log', async () => {
          const before = await pcChatKeys(request)
          // A generation the PC lost: a member's device sealed a message
          // with it, which the PC can't read. And one that sealed nothing.
          const lost = newChatKey()
          const unused = newChatKey()
          await service.runScript('setChatLog.ts', [churchId, 'on'])
          const minted = await request.post('/api/sync/cloud/devices', {
            data: { userId: user.id, name: 'E2E chat key lost' },
          })
          expect(minted.status()).toBe(201)
          const token = (await minted.json()).data.token as string
          const auth = { Authorization: `Bearer ${token}` }
          const sender = (
            await (
              await fetch(`${service.url}/sync/churches/${churchId}/device`, {
                headers: auth,
              })
            ).json()
          ).userId as string
          // The church's first room: its id isn't 1 once an earlier spec on
          // this server removed and re-made it.
          const [room] = (
            (await (await request.get('/api/chat/rooms')).json()).data as {
              id: number
              name: string
            }[]
          ).sort((a, b) => a.id - b.id)
          const messageId = crypto.randomUUID().replaceAll('-', '')
          const sealed = await sealCloudChatEntry(
            {
              v: 1,
              kind: 'message',
              room: room.id,
              roomName: room.name,
              text: `Sealed with a lost key ${Date.now()}`,
              name: user.name,
              sentAt: Date.now(),
              sender,
            },
            { id: lost.id, cryptoKey: await importChatKey(lost, false) },
            { churchId, messageId },
          )
          await expect
            .poll(
              async () =>
                (
                  await fetch(
                    `${service.url}/chat/churches/${churchId}/messages`,
                    {
                      method: 'POST',
                      headers: { ...auth, 'Content-Type': 'application/json' },
                      body: JSON.stringify({ messageId, ...sealed }),
                    },
                  )
                ).status,
              { timeout: 30_000 },
            )
            .toBe(201)
          // The PC's bridge, idle while the log was off, wakes at its next
          // message and reads the log.
          const wake = await request.post(
            `/api/chat/rooms/${room.id}/messages`,
            {
              data: { text: `Wakes the bridge ${Date.now()}` },
            },
          )
          expect(wake.status()).toBe(201)
          await expect
            .poll(
              async () =>
                (await (await request.get('/api/chat/cloud')).json()).data
                  .status,
              { timeout: 30_000 },
            )
            .toBe('on')
          await giveDeviceChatKey(app, churchId, lost)
          await giveDeviceChatKey(app, churchId, unused)
          // Each connection gives back what the PC lacks: once the PC read
          // the log, the lost one is taken.
          await expect(async () => {
            await app.reload()
            await expect
              .poll(
                async () => (await pcChatKeys(request)).keys.map((k) => k.id),
                { timeout: 5_000 },
              )
              .toEqual([lost.id, ...before.keys.map((k) => k.id)])
          }).toPass({ timeout: 60_000 })
          const after = await pcChatKeys(request)
          expect(after.current).toBe(before.current)
          expect(after.keys[0]).toEqual(lost)
          expect(after.keys.map((k) => k.id)).not.toContain(unused.id)
          await service.runScript('setChatLog.ts', [churchId, 'off'])
        })

        await test.step('a server holding none of the phone’s keys gets none back, and its keys wait for the user', async () => {
          const held = await heldChatKeyIds(app, churchId)
          const forged = newChatKey()
          const given: string[] = []
          const warnings: string[] = []
          app.on('console', (entry) => {
            if (entry.type() === 'warning') warnings.push(entry.text())
          })
          await app.route('**/api/chat/keys', (route) => {
            if (route.request().method() === 'POST') {
              given.push(route.request().postData() ?? '')
              return route.fulfill({ status: 500, json: {} })
            }
            return route.fulfill({
              json: {
                data: { churchId, current: forged.id, keys: [forged] },
              },
            })
          })
          await app.reload()
          const confirm = app.getByTestId('chat-keys-confirm')
          await expect(confirm).toBeVisible({ timeout: 30_000 })
          expect(
            warnings.some((w) =>
              w.includes('The PC holds none of this device’s chat keys'),
            ),
          ).toBe(true)
          await confirm.getByRole('button', { name: 'Not now' }).click()
          await expect(confirm).toBeHidden()
          expect(given).toEqual([])
          expect(await heldChatKeyIds(app, churchId)).toEqual({
            current: held?.current,
            ids: held?.ids,
          })
          await app.unrouteAll({ behavior: 'ignoreErrors' })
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

        // The PC notices at its next sync: the church's read path moved
        expect((await request.post('/api/sync/now')).ok()).toBe(true)
        await expect
          .poll(async () => (await pcChatKeys(request)).current, {
            timeout: 30_000,
          })
          .not.toBe(before.current)
        const after = await pcChatKeys(request)
        expect(
          after.keys.map((key) => key.id).slice(0, before.keys.length),
        ).toEqual(before.keys.map((key) => key.id))

        // And as it lists its access links: the dead one goes
        const links = (await (await request.get('/api/access-links')).json())
          .data as { name: string }[]
        expect(links.some((link) => link.name === name)).toBe(false)
      } finally {
        for (const id of created) await request.delete(`/api/users/${id}`)
      }
    })
  })
