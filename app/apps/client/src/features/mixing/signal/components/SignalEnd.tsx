import { useTranslation } from 'react-i18next'

/** The page once the check is over, stopped, or its link expired. */
export function SignalEnd({
  reason,
}: {
  reason: 'done' | 'cancelled' | 'expired'
}) {
  const { t } = useTranslation('mixing')
  return (
    <section
      data-testid="signal-end"
      data-reason={reason}
      className="flex flex-col items-center gap-2 py-16 text-center"
    >
      <h1 className="text-lg font-semibold text-fg">
        {t(`signal.end.${reason}.title`)}
      </h1>
      <p className="text-sm text-fg-label">
        {t(`signal.end.${reason}.detail`)}
      </p>
    </section>
  )
}
