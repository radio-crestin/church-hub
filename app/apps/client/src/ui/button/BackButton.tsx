import { ArrowLeft, ChevronLeft } from 'lucide-react'
import { useTranslation } from 'react-i18next'

import { useIsPhone } from '~/hooks/useIsPhone'
import { KeyboardShortcutBadge } from '../kbd'

interface BackButtonProps {
  /**
   * The page it leads back to, by name: "Songs", "Presentations", a program's
   * title. Undefined for a page with no name: the button only says "Back".
   */
  destination: string | undefined
  onClick: () => void
  /** Shows the Esc keycap: only where Esc goes back too. */
  escapeGoesBack?: boolean
  /** On a phone, a bare chevron at the title's start, its page only read out. */
  compactOnPhone?: boolean
  testId?: string
  className?: string
}

/**
 * The way back to the parent page, top-left of a page header: an arrow and the
 * page it leads to, read as "Back to …" by screen readers and in its tooltip.
 */
export function BackButton({
  destination,
  onClick,
  escapeGoesBack,
  compactOnPhone,
  testId,
  className = '',
}: BackButtonProps) {
  const { t } = useTranslation('common')
  const isPhone = useIsPhone()
  const name = destination
    ? t('backButton.to', { name: destination })
    : t('backButton.back')
  if (compactOnPhone && isPhone) {
    return (
      <button
        type="button"
        onClick={onClick}
        aria-label={name}
        data-testid={testId}
        className={`inline-flex h-11 w-11 shrink-0 items-center justify-center rounded-lg text-fg transition-colors active:bg-hover focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-focus ${className}`}
      >
        <ChevronLeft size={24} strokeWidth={1.75} />
      </button>
    )
  }
  return (
    <button
      type="button"
      onClick={onClick}
      aria-label={name}
      data-tooltip={name}
      data-testid={testId}
      className={`inline-flex h-11 min-w-0 max-w-[45vw] shrink-0 items-center gap-1.5 rounded-lg pl-2 pr-2.5 text-sm font-medium text-fg-label transition-colors hover:bg-hover hover:text-fg focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-inset focus-visible:ring-focus sm:max-w-[16rem] md:h-8 ${className}`}
    >
      <ArrowLeft size={16} strokeWidth={1.5} className="shrink-0" />
      <span className="truncate">{destination ?? t('backButton.back')}</span>
      {escapeGoesBack && (
        <KeyboardShortcutBadge
          shortcut="Escape"
          variant="muted"
          className="ml-0.5 shrink-0"
        />
      )}
    </button>
  )
}
