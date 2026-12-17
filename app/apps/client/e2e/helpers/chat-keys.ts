import {
  type ChatKeyBundle,
  chatKeyFragment,
  fromBase64Url,
  importChatKey,
  newChatKey,
  parseChatKeyFragment,
} from '@church-hub/chat-crypto'
import { type APIRequestContext, expect, type Page } from '@playwright/test'

import { rawRequest } from './raw-request'

/** The PC's chat keys, as a user with `chat.use` (the super admin) reads them. */
export async function pcChatKeys(
  request: APIRequestContext,
): Promise<ChatKeyBundle> {
  const response = await request.get('/api/chat/keys')
  expect(response.status()).toBe(200)
  return (await response.json()).data as ChatKeyBundle
}

/** What `token` gets from /api/chat/keys: its status, and the keys on 200. */
export async function chatKeysFor(base: string, token: string) {
  const response = await rawRequest(base, '/api/chat/keys', {
    headers: { 'X-User-Auth': token },
  })
  return {
    status: response.status,
    bundle:
      response.status === 200
        ? ((JSON.parse(response.body) as { data: ChatKeyBundle }).data ?? null)
        : null,
  }
}

/** The chat keys a link carries in its fragment (`ck`), or null. */
export function chatKeysOfLink(link: string): ChatKeyBundle | null {
  const fragment = link.split('#')[1]
  const ck = fragment && new URLSearchParams(fragment).get('ck')
  return ck ? parseChatKeyFragment(ck) : null
}

/**
 * The keys a device keeps in its IndexedDB for the church (`local` before
 * it connects to the cloud), each proven against the PC's: the page
 * encrypts a probe with its own CryptoKey (a browser's can't be read out),
 * and the PC's key of that id must open it. Null: it holds none.
 */
export async function deviceChatKeys(
  app: Page,
  pc: ChatKeyBundle,
): Promise<{ current: string; ids: string[] } | null> {
  const held = await app.evaluate(async (scope) => {
    const db = await new Promise<IDBDatabase>((resolve, reject) => {
      const open = indexedDB.open('church-hub-chat-keys')
      open.onupgradeneeded = () =>
        open.result.createObjectStore('rings', { keyPath: 'scope' })
      open.onsuccess = () => resolve(open.result)
      open.onerror = () => reject(open.error)
    })
    const ring = await new Promise<{
      current: string
      keys: { id: string; cryptoKey: CryptoKey }[]
    } | null>((resolve, reject) => {
      const get = db.transaction('rings').objectStore('rings').get(scope)
      get.onsuccess = () => resolve(get.result ?? null)
      get.onerror = () => reject(get.error)
    })
    db.close()
    if (!ring) return null
    const iv = new Uint8Array(12)
    const probes = await Promise.all(
      ring.keys.map(async ({ id, cryptoKey }) => ({
        id,
        sealed: Array.from(
          new Uint8Array(
            await crypto.subtle.encrypt(
              { name: 'AES-GCM', iv },
              cryptoKey,
              new TextEncoder().encode(id),
            ),
          ),
        ),
      })),
    )
    return { current: ring.current, probes }
  }, pc.churchId ?? 'local')
  if (!held) return null
  for (const { id, sealed } of held.probes) {
    const key = pc.keys.find((one) => one.id === id)
    expect(key, `the PC has the device's key ${id}`).toBeTruthy()
    const cryptoKey = await importChatKey(
      key as ChatKeyBundle['keys'][0],
      false,
    )
    const opened = await crypto.subtle.decrypt(
      { name: 'AES-GCM', iv: new Uint8Array(12) },
      cryptoKey,
      new Uint8Array(sealed),
    )
    expect(new TextDecoder().decode(opened)).toBe(id)
  }
  return { current: held.current, ids: held.probes.map((probe) => probe.id) }
}

/**
 * Puts a generation the PC never had into the phone app's keys, as a phone
 * paired before the PC was reinstalled holds one (the app keeps them
 * readable).
 */
export async function giveDeviceChatKey(
  app: Page,
  churchId: string,
  key: { id: string; key: string },
) {
  const raw = Array.from(fromBase64Url(key.key))
  await app.evaluate(
    async ({ churchId, id, raw }) => {
      const cryptoKey = await crypto.subtle.importKey(
        'raw',
        new Uint8Array(raw),
        { name: 'AES-GCM' },
        true,
        ['encrypt', 'decrypt'],
      )
      const db = await new Promise<IDBDatabase>((resolve, reject) => {
        const open = indexedDB.open('church-hub-chat-keys')
        open.onsuccess = () => resolve(open.result)
        open.onerror = () => reject(open.error)
      })
      await new Promise<void>((resolve, reject) => {
        const transaction = db.transaction('rings', 'readwrite')
        const store = transaction.objectStore('rings')
        const get = store.get(churchId)
        get.onsuccess = () => {
          const ring = get.result
          store.put({ ...ring, keys: [{ id, cryptoKey }, ...ring.keys] })
        }
        transaction.oncomplete = () => resolve()
        transaction.onerror = () => reject(transaction.error)
      })
      db.close()
    },
    { churchId, id: key.id, raw },
  )
}

/**
 * Whether `token` is refused the chat keys: 401, or 403 where a request
 * from this computer falls back to its view-only access.
 */
export async function refusedChatKeys(base: string, token: string) {
  return [401, 403].includes((await chatKeysFor(base, token)).status)
}

/**
 * The ids a device keeps for the church (`local` before the cloud), as
 * stored, proven against nothing: for keys the PC never had (a forged
 * link's). Null: it holds none.
 */
export async function heldChatKeyIds(
  app: Page,
  churchId: string | null,
): Promise<{ current: string; ids: string[] } | null> {
  return app.evaluate(async (scope) => {
    const db = await new Promise<IDBDatabase>((resolve, reject) => {
      const open = indexedDB.open('church-hub-chat-keys')
      open.onupgradeneeded = () =>
        open.result.createObjectStore('rings', { keyPath: 'scope' })
      open.onsuccess = () => resolve(open.result)
      open.onerror = () => reject(open.error)
    })
    const ring = await new Promise<{
      current: string
      keys: { id: string }[]
    } | null>((resolve, reject) => {
      const get = db.transaction('rings').objectStore('rings').get(scope)
      get.onsuccess = () => resolve(get.result ?? null)
      get.onerror = () => reject(get.error)
    })
    db.close()
    return ring && { current: ring.current, ids: ring.keys.map((k) => k.id) }
  }, churchId ?? 'local')
}

/** A `ck` value carrying a key the PC never made, as a forged link would. */
export function forgedChatKeyParam(churchId: string | null) {
  const key = newChatKey()
  return {
    key,
    ck: chatKeyFragment({ churchId, current: key.id, keys: [key] }),
  }
}
