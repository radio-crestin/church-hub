import { useTranslation } from 'react-i18next'

export type StripView = 'channels' | 'buses' | 'main' | 'console'

interface StripViewSwitchProps {
  value: StripView
  views: readonly StripView[]
  onChange: (view: StripView) => void
}

/** Channels, Buses (and on a phone Main and Console): which strips the desk shows. */
export function StripViewSwitch({
  value,
  views,
  onChange,
}: StripViewSwitchProps) {
  const { t } = useTranslation('mixing')
  return (
    <div
      role="group"
      aria-label={t('mixer.viewLabel')}
      data-testid="mixing-layer"
      className="flex gap-1 rounded-lg bg-field p-1 sm:w-fit"
    >
      {views.map((view) => (
        <button
          key={view}
          type="button"
          aria-pressed={view === value}
          onClick={() => onChange(view)}
          data-testid={`mixing-view-${view}`}
          className={`h-8 min-w-0 flex-1 rounded-md px-3 text-sm font-medium transition-colors pointer-coarse:h-11 focus:outline-none focus-visible:ring-1 focus-visible:ring-focus sm:flex-none ${
            view === value
              ? 'bg-selected text-fg'
              : 'text-fg-label hover:text-fg'
          }`}
        >
          {t(`mixer.${view}`)}
        </button>
      ))}
    </div>
  )
}
