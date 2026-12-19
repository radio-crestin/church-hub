import { useTranslation } from 'react-i18next'

/** Which is which: the new value solid, the one it replaces dashed. */
export function BeforeLegend() {
  const { t } = useTranslation('mixing')
  return (
    <div className="flex flex-wrap items-center gap-x-4 gap-y-1 text-xs text-fg-label">
      <span className="flex items-center gap-1.5">
        <svg width="16" height="4" aria-hidden="true">
          <line
            x1="0"
            x2="16"
            y1="2"
            y2="2"
            strokeWidth="1.5"
            className="stroke-fg-hint"
            strokeDasharray="4 3"
          />
        </svg>
        {t('shown.before')}
      </span>
      <span className="flex items-center gap-1.5">
        <svg width="16" height="4" aria-hidden="true">
          <line
            x1="0"
            x2="16"
            y1="2"
            y2="2"
            strokeWidth="1.5"
            className="stroke-fg"
          />
        </svg>
        {t('shown.after')}
      </span>
    </div>
  )
}
