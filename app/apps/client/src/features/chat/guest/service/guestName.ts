/** The name a guest chose, kept on their device for the next visit. */
const KEY = 'church-hub:chat-guest-name'

export const readGuestName = () => localStorage.getItem(KEY) ?? ''

export function writeGuestName(name: string): void {
  localStorage.setItem(KEY, name)
}
