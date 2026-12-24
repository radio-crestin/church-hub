import { Plus, Search } from 'lucide-react'
import { useTranslation } from 'react-i18next'

import { TerminalTab } from './TerminalTab'
import { useInfo } from '../../hooks/useInfoLine'
import type { TerminalInfo } from '../types'
import { isMac } from '../utils/isMac'

interface TerminalStatusBarProps {
  terminals: TerminalInfo[]
  selected: string | null
  onSelect: (id: string) => void
  canRun: boolean
  onClose: (terminal: TerminalInfo) => void
  /** Opens the new-session form; absent when it is open. */
  onNew?: () => void
  /** Opens Find; absent for a conversation, which has none. */
  onSearch?: () => void
}

const ICON_BUTTON =
  'flex size-7 shrink-0 items-center justify-center rounded-md text-fg-label hover:bg-hover hover:text-fg focus:outline-none focus-visible:ring-1 focus-visible:ring-focus max-md:size-11'

/** The last part of a folder's path, whichever separator it uses. */
const folderName = (path: string) =>
  path.split(/[\\/]/).filter(Boolean).at(-1) ?? path

/**
 * The sessions in one thin row along the terminal's edge, like Ableton's
 * status bar: each with a dot (green while it runs, grey once it ended)
 * and its name, then Find, and at the end who else watches the selected
 * one and the folder it was started in, when one was chosen.
 */
export function TerminalStatusBar({
  terminals,
  selected,
  onSelect,
  canRun,
  onClose,
  onNew,
  onSearch,
}: TerminalStatusBarProps) {
  const { t } = useTranslation('mixing')
  const current = terminals.find((terminal) => terminal.id === selected)
  const chosenFolder =
    current && current.cwd !== current.sessionDir ? current.cwd : null
  const others = Math.max(0, (current?.viewers ?? 0) - 1)
  const newInfo = useInfo(t('terminals.info.new'))
  const searchInfo = useInfo(
    t('terminals.info.search', { shortcut: isMac() ? '⌘F' : 'Ctrl+Shift+F' }),
  )
  return (
    <div className="flex h-9 shrink-0 items-center gap-2 border-line bg-panel px-1 max-md:h-12 max-md:border-b md:border-t">
      <div
        role="group"
        aria-label={t('terminals.sessions')}
        data-testid="mixing-terminal-sessions"
        className="flex min-w-0 items-center gap-0.5 overflow-x-auto scrollbar-none"
      >
        {terminals.map((terminal) => (
          <TerminalTab
            key={terminal.id}
            terminal={terminal}
            active={terminal.id === selected}
            canRun={canRun}
            onSelect={() => onSelect(terminal.id)}
            onClose={() => onClose(terminal)}
            iconButton={ICON_BUTTON}
          />
        ))}
        {onNew && (
          <button
            type="button"
            aria-label={t('terminals.new.title')}
            data-testid="mixing-terminal-new"
            onClick={onNew}
            {...newInfo}
            className={ICON_BUTTON}
          >
            <Plus size={14} strokeWidth={1.5} aria-hidden />
          </button>
        )}
      </div>
      {current && (
        <p
          data-testid="mixing-terminal-info"
          className="ml-auto min-w-0 truncate text-xs text-fg-hint max-md:hidden"
          data-tooltip={chosenFolder ?? undefined}
        >
          {others > 0 && (
            <span className="tabular-nums">
              {t('terminals.watching', { count: others })}
            </span>
          )}
          {others > 0 && chosenFolder && ' · '}
          {chosenFolder && folderName(chosenFolder)}
        </p>
      )}
      {onSearch && (
        <button
          type="button"
          aria-label={t('terminals.search.label')}
          data-testid="mixing-terminal-search-open"
          onClick={onSearch}
          {...searchInfo}
          className={`${ICON_BUTTON} max-md:ml-auto`}
        >
          <Search size={14} strokeWidth={1.5} aria-hidden />
        </button>
      )}
    </div>
  )
}
