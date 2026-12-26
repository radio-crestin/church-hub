import { randomUUID } from '~/utils/randomUUID'

const KEY = 'church-hub:chat-device'

/**
 * This device's random id in the chat (localStorage), made the first time it
 * is asked for. It goes with what is sent from here, so someone signed in on
 * two devices has a message from one unread on the other.
 */
export function chatDeviceId(): string {
  const stored = localStorage.getItem(KEY)
  if (stored) return stored
  const id = randomUUID()
  localStorage.setItem(KEY, id)
  return id
}
