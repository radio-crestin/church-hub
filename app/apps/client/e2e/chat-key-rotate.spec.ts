import { expect, test } from '@playwright/test'

import { addChatUser } from './helpers/chat-api'
import {
  chatKeysFor,
  chatKeysOfLink,
  deviceChatKeys,
  pcChatKeys,
  refusedChatKeys,
} from './helpers/chat-keys'

/**
 * Removing a device or a member gives the chat key a new generation, which
 * only the remaining devices get (CH-239). A removed one is refused at
 * /api/chat/keys. The others get the new generation as it is made, without
 * reconnecting (chat_keys_changed on their socket). Old generations stay, so the history stays readable.
 * Removals covered: an access link deleted, a user's token regenerated
 * (the phones paired with it), a user deactivated, a user deleted.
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
      const token = decodeURIComponent(
        link.url.split('#')[0].split('/').pop() as string,
      )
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
