import { useTranslation } from 'react-i18next'

import type { ViewerLayout } from './useViewerLayout'

const LAYOUTS: ViewerLayout[] = ['fit', 'shared']

/** "Fit to phone" or "As shared": how a phone lays the screen out. */
export function LayoutToggle({
  layout,
  onChoose,
}: {
  layout: ViewerLayout
  onChoose: (layout: ViewerLayout) => void
}) {
  const { t } = useTranslation('publicApp')
  return (
    <div
      role="radiogroup"
      aria-label={t('watch.layout.label')}
      data-testid="shared-screen-layout"
      className="flex gap-0.5 rounded-lg bg-field p-0.5"
    >
      {LAYOUTS.map((option) => (
        <button
          key={option}
          type="button"
          role="radio"
          aria-checked={layout === option}
          data-testid={`shared-screen-layout-${option}`}
          onClick={() => onChoose(option)}
          className={`h-10 rounded-md px-3 text-sm transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-focus ${
            layout === option
              ? 'bg-selected text-fg'
              : 'text-fg-label hover:text-fg'
          }`}
        >
          {t(`watch.layout.${option}`)}
        </button>
      ))}
    </div>
  )
}
