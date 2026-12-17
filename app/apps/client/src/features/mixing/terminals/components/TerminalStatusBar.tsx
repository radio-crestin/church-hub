import { Plus, X } from 'lucide-react'
import { useTranslation } from 'react-i18next'

import type { TerminalInfo } from '../types'

interface TerminalStatusBarProps {
  terminals: TerminalInfo[]
  selected: string | null
  onSelect: (id: string) => void
  canRun: boolean
  onClose: (terminal: TerminalInfo) => void
  /** Opens the new-session form; absent when it is open. */
  onNew?: () => void
}

/**
 * The sessions in one thin row under the terminal, like Ableton's status
 * bar: each with a dot (green while it runs, grey once it ended) and its
 * name; the selected one's folder and how many watch it at the end.
 */
export function TerminalStatusBar({
  terminals,
  selected,
  onSelect,
  canRun,
  onClose,
  onNew,
}: TerminalStatusBarProps) {
  const { t } = useTranslation('mixing')
  const current = terminals.find((terminal) => terminal.id === selected)
  return (
    <div className="flex min-h-10 shrink-0 flex-wrap items-center gap-x-3 gap-y-1 rounded-lg border border-line bg-panel px-1.5 py-1">
      <div
        role="tablist"
        aria-label={t('terminals.sessions')}
        data-testid="mixing-terminal-sessions"
        className="flex min-w-0 items-center gap-1 overflow-x-auto scrollbar-thin"
      >
        {terminals.map((terminal) => {
          const active = terminal.id === selected
          const status = terminal.running
            ? t('terminals.status.running')
            : terminal.error
              ? t('terminals.status.failed')
              : t('terminals.status.exited', {
                  code: terminal.exitCode ?? '–',
                })
          return (
            <div
              key={terminal.id}
              className={`flex shrink-0 items-center rounded-md ${active ? 'bg-selected' : 'hover:bg-hover'}`}
            >
              <button
                type="button"
                role="tab"
                aria-selected={active}
                data-testid={`mixing-terminal-tab-${terminal.id}`}
                data-running={terminal.running}
                onClick={() => onSelect(terminal.id)}
                title={`${terminal.label} · ${status}`}
                className="flex h-8 items-center gap-2 rounded-md pr-1 pl-2 text-sm focus:outline-none focus-visible:ring-1 focus-visible:ring-focus max-md:h-11"
              >
                <span
                  aria-hidden
                  className={`size-2 shrink-0 rounded-full ${terminal.running ? 'bg-ok' : 'bg-fg-hint'}`}
                />
                <span className={active ? 'text-fg' : 'text-fg-label'}>
                  {terminal.label}
                </span>
                <span className="sr-only">{status}</span>
                {!terminal.running && (
                  <span
                    aria-hidden
                    className="text-xs text-fg-hint tabular-nums"
                  >
                    {status}
                  </span>
                )}
              </button>
              {canRun && (
                <button
                  type="button"
                  aria-label={t('terminals.closeNamed', {
                    label: terminal.label,
                  })}
                  data-testid={`mixing-terminal-close-${terminal.id}`}
                  onClick={() => onClose(terminal)}
                  className="flex size-8 items-center justify-center rounded-md text-fg-hint hover:text-fg focus:outline-none focus-visible:ring-1 focus-visible:ring-focus max-md:size-11"
                >
                  <X size={14} strokeWidth={1.75} aria-hidden />
                </button>
              )}
            </div>
          )
        })}
        {onNew && (
          <button
            type="button"
            aria-label={t('terminals.new.title')}
            title={t('terminals.new.title')}
            data-testid="mixing-terminal-new"
            onClick={onNew}
            className="flex size-8 shrink-0 items-center justify-center rounded-md text-fg-label hover:bg-hover hover:text-fg focus:outline-none focus-visible:ring-1 focus-visible:ring-focus max-md:size-11"
          >
            <Plus size={16} strokeWidth={1.5} aria-hidden />
          </button>
        )}
      </div>
      {current && (
        <p
          data-testid="mixing-terminal-info"
          className="ml-auto min-w-0 truncate px-1.5 text-xs text-fg-hint"
          title={current.cwd}
        >
          <span className="tabular-nums">
            {t('terminals.watching', { count: current.viewers })}
          </span>
          {' · '}
          {current.cwd}
        </p>
      )}
    </div>
  )
}
