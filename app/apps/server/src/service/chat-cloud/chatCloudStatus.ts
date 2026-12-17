/** What the bridge last learnt of the church's cloud chat: on, off, or no cloud link. */
export type ChatCloudStatus = 'on' | 'off' | 'unlinked'

let status: ChatCloudStatus = 'unlinked'

export const getChatCloudStatus = (): ChatCloudStatus => status

export function setChatCloudStatus(next: ChatCloudStatus): void {
  status = next
}
