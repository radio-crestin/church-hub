import { useTranslation } from 'react-i18next'

/** Marks a livestream that runs now, for the people watching it. */
export function LiveBadge() {
  const { t } = useTranslation('videos')
  return (
    <span
      data-testid="live-badge"
      className="rounded-md bg-live-fill px-1.5 py-0.5 text-xs font-semibold text-white"
    >
      {t('live')}
    </span>
  )
}
