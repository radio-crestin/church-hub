/** What a device keeps of a church's cloud chat, by church id. */
const KEPT = [
  'church-hub:chat-outbox:',
  'church-hub:chat-rooms:',
  'church-hub:chat-members:',
  'church-hub:chat-cloud-status:',
]

/**
 * Drops what this device keeps of a church's cloud chat: its messages not
 * sent yet (they would go out as whoever joins it next here), its rooms,
 * who may chat there and whether it was on.
 */
export function forgetCloudChat(churchId: string): void {
  for (const prefix of KEPT) localStorage.removeItem(`${prefix}${churchId}`)
}
