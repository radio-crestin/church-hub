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
/** A slow Windows PC reads its firewall's rules for up to 15 s. */
const TIMEOUT_MS = 30_000

export async function getLanAccess(): Promise<LanAccess> {
  const { data } = await fetcher<{ data: LanAccess }>(LAN_ACCESS_URL, {
    timeout: TIMEOUT_MS,
  })
  return data
}

export async function turnOnLanAccess(): Promise<LanAccess> {
  const { data } = await fetcher<{ data: LanAccess }>(LAN_ACCESS_URL, {
    method: 'POST',
    timeout: TIMEOUT_MS,
  })
  return data
}
