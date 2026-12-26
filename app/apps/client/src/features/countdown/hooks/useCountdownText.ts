import { useTranslation } from 'react-i18next'

import type { CountdownConfig } from '../types'

/**
 * How a presentation's countdown reads in its lists: what it counts to, how it
 * is shown and what follows its zero.
 */
export function useCountdownText() {
  const { t } = useTranslation('countdown')
  return (config: CountdownConfig, isOff: boolean) => ({
    title:
      config.until === 'time'
        ? t('row.time', { time: config.time })
        : t('row.minutes', { count: config.minutes }),
    detail: isOff
      ? t('row.off')
      : [
          t(`display.${config.display}`),
          t(`row.then.${config.atZero}`, {
            message: config.message.replace(/\s+/g, ' '),
          }),
        ].join(' · '),
  })
}
