import { fetcher } from '~/utils/fetcher'

/** A code of the direct link: a few minutes' sign-in for the church network. */
export interface DirectCode {
  code: string
  /** Epoch ms it stops working. */
  expiresAt: number
}

export async function makeDirectCode(userId: number): Promise<DirectCode> {
  const { data } = await fetcher<{ data: DirectCode }>(
    '/api/direct-link/codes',
    {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ userId }),
    },
  )
  return data
}

/** The codes and links from before the network was encrypted. */
export interface OldSignIns {
  count: number
  /** Epoch ms one was last used; null: not since the update. */
  lastUsedAt: number | null
}

export async function getOldSignIns(): Promise<OldSignIns> {
  const { data } = await fetcher<{ data: OldSignIns }>('/api/old-sign-ins')
  return data
}

export async function stopOldSignIns(): Promise<OldSignIns> {
  const { data } = await fetcher<{ data: OldSignIns }>('/api/old-sign-ins', {
    method: 'DELETE',
  })
  return data
}
