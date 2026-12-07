import { ArrowLeft } from 'lucide-react'
import { useTranslation } from 'react-i18next'

import { KeyboardShortcutBadge } from '../kbd'
import { Tooltip } from '../tooltip'

interface BackButtonProps {
  /** The page it leads back to, by name: "Songs", "Presentations", a program's title. */
  destination: string
  onClick: () => void
  /** Shows the Esc keycap: only where Esc goes back too. */
  escapeGoesBack?: boolean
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
  testId,
  className = '',
}: BackButtonProps) {
  const { t } = useTranslation('common')
  const name = t('backButton.to', { name: destination })
  return (
    <Tooltip content={name} position="bottom" className="min-w-0 shrink-0">
      <button
        type="button"
        onClick={onClick}
        aria-label={name}
        data-testid={testId}
        className={`inline-flex h-11 min-w-0 max-w-[45vw] items-center gap-1.5 rounded-lg pl-2 pr-2.5 text-sm font-medium text-fg-label transition-colors hover:bg-hover hover:text-fg focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-inset focus-visible:ring-focus sm:max-w-[16rem] md:h-8 ${className}`}
      >
        <ArrowLeft size={16} strokeWidth={1.5} className="shrink-0" />
        <span className="truncate">{destination}</span>
        {escapeGoesBack && (
          <KeyboardShortcutBadge
            shortcut="Escape"
            variant="muted"
            className="ml-0.5 shrink-0"
          />
        )}
      </button>
    </Tooltip>
  )
}
