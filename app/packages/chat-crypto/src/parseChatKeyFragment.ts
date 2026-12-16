import { isChatKey } from './isChatKey'
import type { ChatKeyBundle } from './types'

/** The bundle in a `ck` value (chatKeyFragment), or null when it isn't one. */
export function parseChatKeyFragment(value: string): ChatKeyBundle | null {
  const [churchId = '', ...entries] = value.split('~')
  if (!/^[A-Za-z0-9_-]{0,64}$/.test(churchId)) return null
  const keys = entries.map((entry) => {
    const [id, key] = entry.split('.')
    return { id, key }
  })
  if (!keys.every(isChatKey)) return null
  const current = keys.at(-1)
  if (!current) return null
  return { churchId: churchId || null, current: current.id, keys }
}
