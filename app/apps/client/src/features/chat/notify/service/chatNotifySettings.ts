/** How this device tells of new messages; per device (localStorage). */
export interface ChatNotifySettings {
  /** Tell of new messages at all (in the app, and by the system when allowed). */
  enabled: boolean
  /** The system's notification sound with them. */
  sound: boolean
}

const KEY = 'church-hub:chat-notify'
const DEFAULTS: ChatNotifySettings = { enabled: true, sound: true }
const listeners = new Set<() => void>()
let cache: ChatNotifySettings | null = null

export function readChatNotifySettings(): ChatNotifySettings {
  if (cache) return cache
  const stored = localStorage.getItem(KEY)
  cache = stored ? { ...DEFAULTS, ...(JSON.parse(stored) as object) } : DEFAULTS
  return cache
}

export function writeChatNotifySettings(
  change: Partial<ChatNotifySettings>,
): void {
  cache = { ...readChatNotifySettings(), ...change }
  localStorage.setItem(KEY, JSON.stringify(cache))
  for (const listener of listeners) listener()
}

export function subscribeChatNotifySettings(listener: () => void) {
  listeners.add(listener)
  return () => {
    listeners.delete(listener)
  }
}
