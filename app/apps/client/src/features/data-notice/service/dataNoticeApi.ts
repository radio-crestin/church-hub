import { fetcher } from '~/utils/fetcher'

/**
 * What happened to this computer's data at startup (server
 * service/data-notice): an older Church Hub opened data a newer one saved,
 * after keeping a copy of it (`keptIn`, null when that failed).
 */
export interface DataNotice {
  kind: 'downgrade'
  at: string
  fromVersion: string
  toVersion: string
  keptIn: string | null
}

const DATA_NOTICE_URL = '/api/database/notice'

export async function getDataNotice(): Promise<DataNotice | null> {
  const body = await fetcher<{ data?: DataNotice | null; error?: string }>(
    DATA_NOTICE_URL,
  )
  if (body.error) throw new Error(body.error)
  return body.data ?? null
}

export async function dismissDataNotice(): Promise<void> {
  const body = await fetcher<{ error?: string }>(DATA_NOTICE_URL, {
    method: 'DELETE',
  })
  if (body.error) throw new Error(body.error)
}
