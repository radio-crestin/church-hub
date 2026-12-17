import { useTranslation } from 'react-i18next'

import { Button } from '~/ui/button'
import type { TerminalInfo } from '../types'

interface TerminalExitBarProps {
  terminal: TerminalInfo
  exitCode: number | null
  canRun: boolean
  onRestart: () => void
  onClose: () => void
}

/** Under an ended terminal: how it ended, and Restart or Close for whoever may run terminals. */
export function TerminalExitBar({
  terminal,
  exitCode,
  canRun,
  onRestart,
  onClose,
}: TerminalExitBarProps) {
  const { t } = useTranslation('mixing')
  const ended = terminal.error
    ? t('terminals.exit.failed', {
        label: terminal.label,
        error: terminal.error,
      })
    : exitCode === null
      ? t('terminals.exit.ended', { label: terminal.label })
      : t('terminals.exit.code', { label: terminal.label, code: exitCode })
  return (
    <div
      data-testid="mixing-terminal-exit"
      className="flex shrink-0 flex-wrap items-center gap-2 border-t border-line bg-panel px-3 py-2"
    >
      <span className="min-w-0 flex-1 text-sm text-fg-label">{ended}</span>
      {canRun && (
        <>
          <Button
            size="sm"
            variant="secondary"
            onClick={onClose}
            data-testid="mixing-terminal-exit-close"
            className="max-md:h-11"
          >
            {t('terminals.close')}
          </Button>
          <Button
            size="sm"
            onClick={onRestart}
            data-testid="mixing-terminal-restart"
            className="max-md:h-11"
          >
            {t('terminals.restart')}
          </Button>
        </>
      )}
    </div>
  )
}
