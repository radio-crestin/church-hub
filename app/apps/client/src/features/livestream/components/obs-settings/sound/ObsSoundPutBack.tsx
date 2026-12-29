import { useTranslation } from 'react-i18next'

import { ObsPutBackButton } from './ObsPutBackButton'

interface ObsSoundPutBackProps {
  /** Unix ms. */
  since: number
  disabled: boolean
  busy: boolean
  onPutBack: () => void
}

/** Since when Church Hub sets OBS's sound, with the way back. */
export function ObsSoundPutBack({ since, ...button }: ObsSoundPutBackProps) {
  const { t, i18n } = useTranslation('livestream')
  const date = new Date(since).toLocaleDateString(i18n.language, {
    dateStyle: 'long',
  })
  return (
    <div className="mt-4 flex flex-wrap items-center justify-between gap-3 border-t border-line pt-3">
      <p className="text-sm text-fg-label">
        {t('obsSettings.sound.putBack.since', { date })}
      </p>
      <ObsPutBackButton date={date} {...button} />
    </div>
  )
}
