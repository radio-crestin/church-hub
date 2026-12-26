import type { TFunction } from 'i18next'

import type { CountdownConfig } from '../types'

/** What happens at a countdown's zero, in a line: "At zero: “Welcome!”". */
export function describeAtZero(
  { atZero, message, display }: CountdownConfig,
  t: TFunction<'countdown'>,
): string {
  if (atZero !== 'continue') {
    return t(`live.atZero.${atZero}`, { message: message.replace(/\s+/g, ' ') })
  }
  return display === 'over'
    ? t('live.atZero.continueOver')
    : t('live.atZero.continueSlide')
}
