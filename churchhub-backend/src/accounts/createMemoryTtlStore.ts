import type { SecondaryStorage } from 'better-auth'

/** Above this many entries, a write first drops the expired ones. */
const PRUNE_ABOVE = 10_000

interface Entry {
  value: string
  expiresAt: number
}

/**
 * better-auth's secondary storage in this process's memory: entries expire
 * after their TTL (seconds). For what may be lost with the process: the
 * index of sessions whose truth is their cookie.
 */
export function createMemoryTtlStore(): SecondaryStorage {
  const entries = new Map<string, Entry>()
  const live = (key: string): Entry | null => {
    const entry = entries.get(key)
    if (entry && entry.expiresAt <= Date.now()) entries.delete(key)
    return entry && entry.expiresAt > Date.now() ? entry : null
  }
  const put = (key: string, entry: Entry) => {
    if (entries.size > PRUNE_ABOVE) for (const known of [...entries.keys()]) live(known)
    entries.set(key, entry)
  }
  const expiry = (ttl: number | undefined) => (ttl ? Date.now() + ttl * 1000 : Infinity)
  return {
    get: (key) => live(key)?.value ?? null,
    set: (key, value, ttl) => put(key, { value, expiresAt: expiry(ttl) }),
    delete: (key) => {
      entries.delete(key)
    },
    getAndDelete: (key) => {
      const value = live(key)?.value ?? null
      entries.delete(key)
      return value
    },
    increment: (key, ttl) => {
      const entry = live(key)
      const count = (entry ? Number(entry.value) : 0) + 1
      put(key, { value: String(count), expiresAt: entry?.expiresAt ?? expiry(ttl) })
      return count
    },
  }
}
