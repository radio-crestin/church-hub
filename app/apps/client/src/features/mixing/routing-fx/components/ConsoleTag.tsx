import { SlidersHorizontal } from 'lucide-react'
import { useTranslation } from 'react-i18next'

/**
 * Says that what this view changes is on the console itself, not on the
 * virtual mixer. CH-324 owns the tags: this is the one place its Console tag
 * goes in.
 */
export function ConsoleTag() {
  const { t } = useTranslation('mixing')
  return (
    <span
      data-testid="mixing-console-tag"
      className="inline-flex h-6 items-center gap-1.5 rounded-md bg-field px-2 text-xs font-medium text-fg-label"
    >
      <SlidersHorizontal strokeWidth={1.75} className="h-3.5 w-3.5" />
      {t('routingFx.tag')}
    </span>
  )
}
