import { useTranslation } from 'react-i18next'

import { SegmentedTabs } from '../../agents/components/SegmentedTabs'
import { MixingRequestError } from '../../service/MixingRequestError'
import type { SessionMode } from '../conversation/types'
import { useTerminalActions } from '../hooks/useTerminalActions'
import type { TerminalInfo } from '../types'

const MODES: readonly SessionMode[] = ['conversation', 'terminal']

/**
 * Above an agent's session, for who may run terminals: Conversation or
 * Terminal, the same session either way. While the agent works on a turn
 * the switch waits (the server refuses it): stop it first.
 */
export function SessionModeSwitch({ terminal }: { terminal: TerminalInfo }) {
  const { t } = useTranslation('mixing')
  const { switchMode } = useTerminalActions()
  const busyError =
    switchMode.error instanceof MixingRequestError &&
    switchMode.error.status === 409
  return (
    <div className="flex shrink-0 flex-wrap items-center justify-between gap-x-3 gap-y-1 border-b border-line px-2 py-1.5">
      <SegmentedTabs
        label={t('terminals.mode.label')}
        options={MODES}
        value={
          switchMode.isPending
            ? (switchMode.variables?.mode ?? terminal.mode)
            : terminal.mode
        }
        onChange={(mode) => {
          if (mode !== terminal.mode)
            switchMode.mutate({ id: terminal.id, mode })
        }}
        optionLabel={(mode) => t(`terminals.mode.${mode}`)}
        testId="mixing-session-mode"
      />
      {switchMode.isError && (
        <p
          role="alert"
          data-testid="mixing-session-mode-error"
          className="text-sm text-fg-hint"
        >
          {busyError
            ? t('terminals.mode.busy')
            : (switchMode.error as Error).message}
        </p>
      )}
    </div>
  )
}
