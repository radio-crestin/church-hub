import { ChevronRight } from 'lucide-react'
import { useTranslation } from 'react-i18next'

interface ConsoleTileProps {
  /** How many console settings the edited scene changes. */
  changed: number
  isOpen: boolean
  onOpen: () => void
}

/** The console's own parts beyond its strips (DCAs, mute groups, effects, routing), pinned beside the main mix. */
export function ConsoleTile({ changed, isOpen, onOpen }: ConsoleTileProps) {
  const { t } = useTranslation('mixing')
  return (
    <button
      type="button"
      aria-expanded={isOpen}
      onClick={onOpen}
      data-testid="mixing-console-open"
      className={`flex w-[84px] shrink-0 flex-col items-start gap-1 rounded-lg border border-line p-2 text-left transition-colors hover:bg-hover focus:outline-none focus-visible:ring-1 focus-visible:ring-focus ${isOpen ? 'bg-selected' : 'bg-panel'}`}
    >
      <span className="flex w-full items-center text-sm font-medium text-fg">
        {t('strip.console')}
        <ChevronRight
          aria-hidden
          strokeWidth={1.75}
          className="ml-auto h-3.5 w-3.5 text-fg-label"
        />
      </span>
      <span className="text-xs text-fg-hint">
        {changed > 0
          ? t('scenes.changedCount', { count: changed })
          : t('strip.consoleHint')}
      </span>
    </button>
  )
}
