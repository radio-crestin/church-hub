import { useTranslation } from 'react-i18next'

/** How many proposals wait: a small blue count. */
export function WaitingCount({ count }: { count: number }) {
  const { t } = useTranslation('schedules')
  if (count === 0) return null
  return (
    <span
      className="inline-flex h-5 min-w-5 shrink-0 items-center justify-center rounded-full bg-primary px-1.5 text-xs font-semibold tabular-nums text-white"
      title={t('proposals.waitingCount', { count })}
      aria-label={t('proposals.waitingCount', { count })}
      data-testid="program-proposals-count"
    >
      {count}
    </span>
  )
}
