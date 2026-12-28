import type { TFunction } from 'i18next'

import type { StorageRequest } from '~/features/church-videos'
import { formatDay } from '~/features/church-videos'

/** A church that asked Church Hub for storage sees that it did. */
export function storageRequestText(
  { doneAt, contact, requestedAt }: StorageRequest,
  t: TFunction<'videos'>,
  language: string,
): string {
  return t(doneAt ? 'storageRequest.done' : 'storageRequest.sent', {
    contact,
    day: formatDay(requestedAt, language),
  })
}
