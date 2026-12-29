import { expect, test } from '@playwright/test'

import { addChatUser } from './helpers/chat-api'
import {
  chatKeysFor,
  chatKeysOfLink,
  deviceChatKeys,
  pcChatKeys,
  refusedChatKeys,
} from './helpers/chat-keys'
import { rawRequest } from './helpers/raw-request'

/**
 * Removing a device or a member gives the chat key a new generation, which
 * only the remaining devices get (CH-239). A removed one is refused at
 * /api/chat/keys. The others get the new generation as it is made, without
 * reconnecting (chat_keys_changed on their socket). Old generations stay, so the history stays readable.
 * Removals covered: an access link deleted, a user's token regenerated
 * (the phones paired with it), a user deactivated, a user deleted, and
 * `chat.use` taken away (CH-267), a role without it given. A pairing code
 * carries the current generation alone, read as the keys are. A request for the keys racing a removal
 * never gets the generation the removal made: the PC checks the caller
 * again as it reads them.
 */

test('chat-key-rotate: a removed device doesn’t get the new generation; the others do', async ({
  browser,
  baseURL,
  request,
}) => {
  test.setTimeout(120_000)
  const created: number[] = []
  const base = baseURL as string
  try {
    const stays = await addChatUser(request, ['chat.use'], created)
    const leaves = await addChatUser(request, ['chat.use'], created)
    // A device that stays: a browser signed in as `stays` on a secure address
    // (WebCrypto needs one), its socket open to the PC.
    const device = await browser.newContext({
      storageState: { cookies: [], origins: [] },
    })
    const app = await device.newPage()
    await app.goto(`/api/auth/user/${encodeURIComponent(stays.token)}`)
    const first = await pcChatKeys(request)
    await expect
      .poll(() => deviceChatKeys(app, first).catch(() => null))
      .toEqual({ current: first.current, ids: first.keys.map((k) => k.id) })
    const seen = new Set(first.keys.map((key) => key.id))

    /**
     * After `remove`: `refused` gets nothing, the PC has one more generation
     * with every old one kept, and the device that stays holds it at once.
     */
    const expectRotated = async (refused: string) => {
      const pc = await pcChatKeys(request)
      expect(seen.has(pc.current)).toBe(false)
      expect(pc.keys.map((key) => key.id)).toEqual([...seen, pc.current])
      seen.add(pc.current)
      expect(await refusedChatKeys(base, refused)).toBe(true)
      expect((await chatKeysFor(base, stays.token)).bundle?.current).toBe(
        pc.current,
      )
      await expect
        .poll(() => deviceChatKeys(app, pc).catch(() => null))
        .toEqual({ current: pc.current, ids: pc.keys.map((k) => k.id) })
    }

    await test.step('an access link deleted', async () => {
      const made = await request.post('/api/access-links', {
        data: { userId: leaves.id, name: 'Old tablet', networkOnly: true },
      })
      expect(made.status()).toBe(201)
      const link = (await made.json()).data as { id: string; url: string }
      // Its address carries the keys, in the fragment
      expect(chatKeysOfLink(link.url)?.current).toBe(first.current)
      const token = new URLSearchParams(new URL(link.url).hash.slice(1)).get(
        't',
      ) as string
      expect((await chatKeysFor(base, token)).status).toBe(200)
      expect((await request.delete(`/api/access-links/${link.id}`)).ok()).toBe(
        true,
      )
      await expectRotated(token)
    })

    let leavesToken = leaves.token
    await test.step('a user’s token regenerated: the phones paired with the old one', async () => {
      const regenerated = await request.post(
        `/api/users/${leaves.id}/regenerate-token`,
      )
      expect(regenerated.ok()).toBe(true)
      await expectRotated(leavesToken)
      leavesToken = (await regenerated.json()).data.token
    })

    await test.step('a user deactivated', async () => {
      const deactivated = await request.put(`/api/users/${leaves.id}`, {
        data: { isActive: false },
      })
      expect(deactivated.ok()).toBe(true)
      await expectRotated(leavesToken)
    })

    await test.step('chat.use taken away', async () => {
      const loses = await addChatUser(request, ['chat.use'], created)
      expect((await chatKeysFor(base, loses.token)).status).toBe(200)
      const changed = await request.put(`/api/users/${loses.id}/permissions`, {
        data: { permissions: ['songs.view'] },
      })
      expect(changed.ok()).toBe(true)
      await expectRotated(loses.token)
    })

    await test.step('a role without chat.use given', async () => {
      const moves = await addChatUser(request, ['chat.use'], created)
      expect((await chatKeysFor(base, moves.token)).status).toBe(200)
      const roles = (await (await request.get('/api/roles')).json()).data as {
        id: number
        permissions: string[]
      }[]
      const without = roles.find(
        (role) => !role.permissions.includes('chat.use'),
      )
      expect(without, 'a role without chat.use').toBeTruthy()
      const changed = await request.put(`/api/users/${moves.id}/role`, {
        data: { roleId: without?.id, clearCustomPermissions: true },
      })
      expect(changed.ok()).toBe(true)
      await expectRotated(moves.token)
    })

    await test.step('a pairing code carries the current generation alone, and only for a member', async () => {
      const pairing = async (userId: number, token = stays.token) => {
        const response = await rawRequest(
          base,
          `/api/chat/keys/pairing/${userId}`,
          { headers: { 'X-User-Auth': token } },
        )
        return {
          status: response.status,
          ck:
            response.status === 200
              ? (JSON.parse(response.body).data.ck as string | null)
              : null,
        }
      }
      const pc = await pcChatKeys(request)
      const own = await pairing(stays.id)
      expect(own.status).toBe(200)
      const carried = chatKeysOfLink(`x#ck=${own.ck}`)
      expect(carried?.current).toBe(pc.current)
      expect(carried?.keys.map((key) => key.id)).toEqual([pc.current])
      expect((await pairing(leaves.id)).ck).toBeNull()
      expect([401, 403]).toContain(
        (await pairing(stays.id, leavesToken)).status,
      )
    })

    await test.step('a request for the keys racing a removal never gets the new generation', async () => {
      const racer = await addChatUser(request, ['chat.use'], created)
      const asks = Array.from({ length: 20 }, () =>
        chatKeysFor(base, racer.token),
      )
      const removed = request.delete(`/api/users/${racer.id}`)
      const answers = await Promise.all(asks)
      expect((await removed).ok()).toBe(true)
      created.splice(created.indexOf(racer.id), 1)
      await expectRotated(racer.token)
      const newest = [...seen].at(-1)
      for (const { bundle } of answers) {
        expect(bundle?.keys.map((key) => key.id) ?? []).not.toContain(newest)
      }
    })

    await test.step('a user deleted', async () => {
      const gone = await addChatUser(request, ['chat.use'], created)
      expect((await chatKeysFor(base, gone.token)).status).toBe(200)
      expect((await request.delete(`/api/users/${gone.id}`)).ok()).toBe(true)
      created.pop()
      await expectRotated(gone.token)
    })
    await device.close()
  } finally {
    for (const id of created) await request.delete(`/api/users/${id}`)
  }
})
