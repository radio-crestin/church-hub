import { fetcher } from '~/utils/fetcher'

/** What the first start after an update may show (server service/after-update). */
export type AfterUpdateNotice = 'whats-new' | 'cloud-backup'

/** This computer's last update; null on an install that never had one. */
export interface AfterUpdate {
  /** Null for a version from before it was remembered. */
  fromVersion: string | null
  toVersion: string
  /** Closed until the next update. */
  closed: AfterUpdateNotice[]
}

export interface AfterUpdateState {
  update: AfterUpdate | null
  /** A presentation, a live stream or a recording runs now. */
  onAir: boolean
}

const AFTER_UPDATE_URL = '/api/after-update'

export async function getAfterUpdate(): Promise<AfterUpdateState> {
  const body = await fetcher<{ data?: AfterUpdateState; error?: string }>(
    AFTER_UPDATE_URL,
  )
  if (!body.data) throw new Error(body.error ?? 'after-update not read')
  return body.data
}

/** Reaches the server even when the page goes as it is sent. */
export async function closeAfterUpdateNotice(
  notice: AfterUpdateNotice,
): Promise<void> {
  const body = await fetcher<{ error?: string }>(
    `${AFTER_UPDATE_URL}/${notice}`,
    { method: 'DELETE', keepalive: true },
  )
  if (body.error) throw new Error(body.error)
}
