import { useTranslation } from 'react-i18next'

interface CustomUiFallbackProps {
  title: string
  /** Why it couldn't show: 'timeout', 'gone', or the component's error. */
  reason: string
}

/** What shows instead of an agent-made component that failed: its title, why, and that a typed answer still works. */
export function CustomUiFallback({ title, reason }: CustomUiFallbackProps) {
  const { t } = useTranslation('questionUi')
  const why =
    reason === 'timeout'
      ? t('custom.timeout')
      : reason === 'gone'
        ? t('custom.gone')
        : t('custom.error')
  return (
    <div
      role="alert"
      data-testid="question-ui-custom-fallback"
      className="flex flex-col gap-1 rounded-lg border border-line bg-field p-3"
    >
      <p className="text-sm font-medium text-fg">{title}</p>
      <p className="text-sm text-fg-label">{why}</p>
      {reason !== 'timeout' && reason !== 'gone' && reason && (
        <details className="text-xs text-fg-hint">
          <summary className="cursor-pointer">{t('custom.details')}</summary>
          <pre className="mt-1 whitespace-pre-wrap break-words font-mono">
            {reason}
          </pre>
        </details>
      )}
    </div>
  )
}
