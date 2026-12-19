import { X } from 'lucide-react'
import { useTranslation } from 'react-i18next'

import { useInfo } from '../../hooks/useInfoLine'
import type { TerminalInfo } from '../types'

interface TerminalTabProps {
  terminal: TerminalInfo
  active: boolean
  canRun: boolean
  onSelect: () => void
  onClose: () => void
  /** The status bar's icon button look. */
  iconButton: string
}

/** One session in the status bar: its dot, its name, and Close. */
export function TerminalTab({
  terminal,
  active,
  canRun,
  onSelect,
  onClose,
  iconButton,
}: TerminalTabProps) {
  const { t } = useTranslation('mixing')
  const status = terminal.running
    ? t('terminals.status.running')
    : terminal.error
      ? t('terminals.status.failed')
      : t('terminals.status.exited')
  const chosenFolder = terminal.cwd !== terminal.sessionDir
  const tabInfo = useInfo(
    chosenFolder
      ? t('terminals.info.sessionIn', {
          label: terminal.label,
          status,
          folder: terminal.cwd,
        })
      : t('terminals.info.session', { label: terminal.label, status }),
  )
  const closeInfo = useInfo(t('terminals.info.close'))
  return (
    <div
      className={`flex shrink-0 items-center rounded-md ${active ? 'bg-field' : 'hover:bg-hover'}`}
    >
      <button
        type="button"
        aria-current={active}
        data-testid={`mixing-terminal-tab-${terminal.id}`}
        data-running={terminal.running}
        onClick={onSelect}
        {...tabInfo}
        className="flex h-7 items-center gap-1.5 rounded-md pr-1 pl-2 text-xs focus:outline-none focus-visible:ring-1 focus-visible:ring-focus max-md:h-11 max-md:text-sm"
      >
        <span
          aria-hidden
          className={`size-1.5 shrink-0 rounded-full ${terminal.running ? 'bg-ok' : 'bg-fg-hint'}`}
        />
        <span className={active ? 'font-medium text-fg' : 'text-fg-label'}>
          {terminal.label}
        </span>
        {terminal.review && (
          <span
            className="rounded-[5px] border border-line px-1.5 text-fg-hint"
            data-testid={`mixing-terminal-review-${terminal.id}`}
          >
            {t('terminals.review')}
          </span>
        )}
        <span className="sr-only">{status}</span>
        {!terminal.running && (
          <span aria-hidden className="text-fg-hint">
            {status}
          </span>
        )}
      </button>
      {canRun && (
        <button
          type="button"
          aria-label={t('terminals.closeNamed', { label: terminal.label })}
          data-testid={`mixing-terminal-close-${terminal.id}`}
          onClick={onClose}
          {...closeInfo}
          className={`${iconButton} size-6 text-fg-hint`}
        >
          <X size={12} strokeWidth={1.75} aria-hidden />
        </button>
      )}
    </div>
  )
}
