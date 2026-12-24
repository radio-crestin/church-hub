import type { TFunction } from 'i18next'

/** What to do about an action the server or the hub refused, from its error code. */
export function videoErrorText(error: Error, t: TFunction<'videos'>): string {
  if (error.message === 'service_unreachable') return t('error.unreachable')
  if (error.message === 'rate_limited') return t('error.tooMany')
  return t('error.other')
}
