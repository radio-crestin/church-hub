import { Search } from 'lucide-react'
import { useTranslation } from 'react-i18next'

import { BarIconButton } from '../../components/workspace/BarIconButton'
import type { TerminalInfo } from '../types'
import { isMac } from '../utils/isMac'

interface TerminalToolsProps {
  terminal: TerminalInfo
  onSearch: () => void
}

/** The shown terminal's tools, at the end of the tabs' row: who else watches it, and Find (a conversation has none). */
export function TerminalTools({ terminal, onSearch }: TerminalToolsProps) {
  const { t } = useTranslation('mixing')
  const others = Math.max(0, terminal.viewers - 1)
  return (
    <div className="ml-auto flex shrink-0 items-center gap-1">
      {others > 0 && (
        <span
          data-testid="mixing-terminal-watching"
          className="px-1 text-xs text-fg-hint tabular-nums max-md:hidden"
        >
          {t('terminals.watching', { count: others })}
        </span>
      )}
      {terminal.mode === 'terminal' && (
        <BarIconButton
          label={t('terminals.info.search', {
            shortcut: isMac() ? '⌘F' : 'Ctrl+Shift+F',
          })}
          testId="mixing-terminal-search-open"
          onClick={onSearch}
        >
          <Search size={16} strokeWidth={1.5} aria-hidden />
        </BarIconButton>
      )}
    </div>
  )
}
