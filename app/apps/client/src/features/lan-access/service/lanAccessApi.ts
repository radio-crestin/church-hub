import { fetcher } from '~/utils/fetcher'

/** Whether the church network reaches this computer (server /api/network/lan-access). */
export interface LanAccess {
  on: boolean
  /**
   * The operating system keeps the network out (not allowed, or a firewall);
   * null when the computer can't tell.
   */
  blocked: boolean | null
  /** The computer's operating system, as Node names it (darwin, win32, linux). */
  platform: string
}

const LAN_ACCESS_URL = '/api/network/lan-access'

export async function getLanAccess(): Promise<LanAccess> {
  const { data } = await fetcher<{ data: LanAccess }>(LAN_ACCESS_URL)
  return data
}

export async function turnOnLanAccess(): Promise<LanAccess> {
  const { data } = await fetcher<{ data: LanAccess }>(LAN_ACCESS_URL, {
    method: 'POST',
  })
  return data
}
