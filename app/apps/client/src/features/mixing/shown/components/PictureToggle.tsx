import { SlidersHorizontal } from 'lucide-react'
import { useTranslation } from 'react-i18next'

interface PictureToggleProps {
  isOpen: boolean
  /** What the row changes ("Lead Vox"), for screen readers. */
  name: string
  onToggle: () => void
  testId?: string
}

/** A row's button that opens its control, drawn before → after, under it. */
export function PictureToggle({
  isOpen,
  name,
  onToggle,
  testId,
}: PictureToggleProps) {
  const { t } = useTranslation('mixing')
  return (
    <button
      type="button"
      aria-expanded={isOpen}
      aria-label={t('shown.showLabel', { name })}
      title={t('shown.showLabel', { name })}
      onClick={onToggle}
      data-testid={testId}
      className={`flex h-8 shrink-0 items-center gap-1 rounded-md px-2 text-xs transition-colors max-md:h-11 max-md:min-w-11 focus:outline-none focus-visible:ring-1 focus-visible:ring-focus ${
        isOpen
          ? 'bg-selected text-fg'
          : 'text-fg-label hover:bg-hover hover:text-fg'
      }`}
    >
      <SlidersHorizontal
        strokeWidth={1.75}
        className="h-3.5 w-3.5"
        aria-hidden="true"
      />
      <span className="max-md:sr-only">
        {isOpen ? t('shown.hide') : t('shown.show')}
      </span>
    </button>
  )
}
