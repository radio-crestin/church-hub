import { MonitorPlay } from 'lucide-react'
import { useTranslation } from 'react-i18next'

interface OpenOnScreenButtonProps {
  /** What is on the screen: a song's title, a verse's reference. */
  itemLabel: string
  onOpen: () => void
  testId: string
}

/**
 * A page header's way to what is on the projector, shown only while
 * something of the page's kind is there. Songs and Bible reopen the page last
 * open on them, so this is how the operator gets back to the live item. On a
 * phone it is the icon alone; the name of the item shows from `sm` up.
 */
export function OpenOnScreenButton({
  itemLabel,
  onOpen,
  testId,
}: OpenOnScreenButtonProps) {
  const { t } = useTranslation('presentation')
  const label = t('openOnScreen.label', { item: itemLabel })

  return (
    <button
      type="button"
      onClick={onOpen}
      aria-label={label}
      title={label}
      data-testid={testId}
      className="inline-flex h-8 min-w-8 items-center justify-center gap-2 rounded-lg bg-raised px-2 text-sm font-medium text-fg shadow-[inset_0_0_0_1px_var(--color-line)] transition-colors hover:bg-hover focus:outline-none focus-visible:ring-2 focus-visible:ring-focus sm:px-3"
    >
      <MonitorPlay size={16} strokeWidth={1.5} className="shrink-0 text-live" />
      <span className="hidden max-w-[200px] truncate sm:inline">
        {itemLabel}
      </span>
    </button>
  )
}
