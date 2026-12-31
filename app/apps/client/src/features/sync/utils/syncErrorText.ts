import { isServiceUnreachable } from '~/features/backend-status/utils/isServiceUnreachable'
import i18n from '~/i18n/config'
import { heavyJobErrorText } from '~/utils/heavyJobErrorText'
import { UPDATE_REQUIRED } from './isTooOldToSync'

/** Why the last sync failed, as the user reads it. */
export function syncErrorText(message: string): string {
  if (message === UPDATE_REQUIRED)
    return i18n.t('sidebar:backendStatus.update.title')
  if (isServiceUnreachable(message))
    return i18n.t('common:errors.serviceUnreachable')
  return heavyJobErrorText(message)
}
