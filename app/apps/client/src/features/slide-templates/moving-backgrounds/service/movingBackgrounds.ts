import { fetchJsonWithStatus } from '~/utils/fetcher'

/** Where a moving background is (`GET /api/media/theme-backgrounds`). */
export interface MovingBackgroundState {
  name: string
  /** In bytes. */
  size: number
  /** `online`: not chosen yet; `ready`: on the church PC, played offline. */
  status: 'online' | 'downloading' | 'ready' | 'failed'
  /** 0 to 1. */
  progress: number
}

const URL = '/api/media/theme-backgrounds'
/** A few megabytes over a church's slow internet; the PC gives up first. */
const DOWNLOAD_MS = 15 * 60_000

async function request<T>(
  url: string,
  init?: Parameters<typeof fetchJsonWithStatus>[1],
): Promise<T> {
  const { status, body } = await fetchJsonWithStatus<{
    data?: T
    error?: string
  }>(url, init)
  if (status >= 400 || body.data === undefined) {
    throw new Error(
      body.error ?? `Moving background request failed (${status})`,
    )
  }
  return body.data
}

export const getMovingBackgrounds = () => request<MovingBackgroundState[]>(URL)

/** Answers once it is on the church PC; throws when it couldn't get there. */
export const downloadMovingBackground = (name: string) =>
  request<MovingBackgroundState>(`${URL}/${name}/download`, {
    method: 'POST',
    timeout: DOWNLOAD_MS,
  })
