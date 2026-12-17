import { useTranslation } from 'react-i18next'

export const ANALYSER_VIEWS = ['spectrum', 'spectrogram'] as const
export type AnalyserView = (typeof ANALYSER_VIEWS)[number]

interface AnalyserViewSwitchProps {
  view: AnalyserView
  onChange: (view: AnalyserView) => void
  /** Each button's test id is `<testIdPrefix>-<view>`. */
  testIdPrefix: string
}

/** Spectrum or spectrogram: the analyser's two pictures, as a segmented switch. */
export function AnalyserViewSwitch({
  view,
  onChange,
  testIdPrefix,
}: AnalyserViewSwitchProps) {
  const { t } = useTranslation('mixing')
  return (
    <div
      role="group"
      aria-label={t('analyser.view')}
      className="flex shrink-0 gap-0.5 rounded-lg bg-field p-0.5"
    >
      {ANALYSER_VIEWS.map((option) => (
        <button
          key={option}
          type="button"
          aria-pressed={option === view}
          onClick={() => onChange(option)}
          data-testid={`${testIdPrefix}-${option}`}
          className={`h-7 rounded-md px-2 text-xs font-medium transition-colors focus:outline-none focus-visible:ring-1 focus-visible:ring-focus [@media(pointer:coarse)]:h-11 ${
            option === view
              ? 'bg-selected text-fg'
              : 'text-fg-label hover:text-fg'
          }`}
        >
          {t(`analyser.${option}`)}
        </button>
      ))}
    </div>
  )
}
