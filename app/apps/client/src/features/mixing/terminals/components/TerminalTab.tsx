import { X } from 'lucide-react'
import { useTranslation } from 'react-i18next'

import type { TerminalInfo } from '../types'
import { isMac } from '../utils/isMac'
import { tabShortcutKeys } from '../utils/tabShortcut'

interface TerminalTabProps {
  terminal: TerminalInfo
  active: boolean
  canRun: boolean
  onSelect: () => void
  onClose: () => void
}

/** The panel every tab opens (TerminalsView). */
export const TERMINAL_PANEL_ID = 'mixing-terminal-panel'

export const terminalTabId = (id: string) => `mixing-terminal-tab-${id}`

/** One terminal's tab: a dot (green while it runs, grey once it ended), its name, and Close. */
export function TerminalTab({
  terminal,
  active,
  canRun,
  onSelect,
  onClose,
}: TerminalTabProps) {
  const { t } = useTranslation('mixing')
  const status = terminal.running
    ? t('terminals.status.running')
    : terminal.error
      ? t('terminals.status.failed')
      : t('terminals.status.exited')
  const { previous, next } = tabShortcutKeys()
  const tabInfo = t('terminals.info.session', {
    label: terminal.label,
    status,
    previous,
    next,
    zoom: `${isMac() ? '⌘' : 'Ctrl'} + / −`,
  })
  const closeInfo = t('terminals.info.close')

  return (
    <div
      role="presentation"
      className={`flex h-8 shrink-0 items-center rounded-lg transition-colors max-md:h-11 ${active ? 'bg-selected' : 'hover:bg-hover'}`}
    >
      <button
        type="button"
        role="tab"
        id={terminalTabId(terminal.id)}
        aria-selected={active}
        aria-controls={active ? TERMINAL_PANEL_ID : undefined}
        aria-keyshortcuts={canRun ? 'Delete' : undefined}
        tabIndex={active ? 0 : -1}
        data-testid={`mixing-terminal-tab-${terminal.id}`}
        data-running={terminal.running}
        onClick={onSelect}
        data-tooltip={tabInfo}
        className={`flex h-full items-center gap-2 rounded-lg pl-2.5 text-sm focus:outline-none focus-visible:ring-1 focus-visible:ring-inset focus-visible:ring-focus ${canRun ? 'pr-1' : 'pr-2.5'} ${active ? 'font-medium text-fg' : 'text-fg-label'}`}
      >
        <span
          aria-hidden
          className={`size-1.5 shrink-0 rounded-full ${terminal.running ? 'bg-ok' : 'bg-fg-hint'}`}
        />
        {terminal.label}
        {terminal.review && (
          <span
            className="rounded-[5px] border border-line px-1.5 text-xs font-normal text-fg-hint"
            data-testid={`mixing-terminal-review-${terminal.id}`}
          >
            {t('terminals.review')}
          </span>
        )}
        <span className="sr-only">{status}</span>
      </button>
      {canRun && (
        <button
          type="button"
          // Delete closes it from the keyboard, so Tab goes from the tabs to +.
          tabIndex={-1}
          aria-label={t('terminals.closeNamed', { label: terminal.label })}
          data-testid={`mixing-terminal-close-${terminal.id}`}
          onClick={onClose}
          data-tooltip={closeInfo}
          className="mr-1 flex size-6 shrink-0 items-center justify-center rounded-md text-fg-hint hover:bg-hover hover:text-fg focus:outline-none focus-visible:ring-1 focus-visible:ring-focus max-md:mr-0 max-md:size-11"
        >
          <X size={14} strokeWidth={1.5} aria-hidden />
        </button>
      )}
    </div>
  )
}
