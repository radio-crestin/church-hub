import { MessageSquareText, SquareTerminal } from 'lucide-react'
import { useTranslation } from 'react-i18next'

import { SegmentedTabs } from '../../agents/components/SegmentedTabs'
import type { SessionMode } from '../conversation/types'
import type { useTerminalActions } from '../hooks/useTerminalActions'
import type { TerminalInfo } from '../types'

const MODES: readonly SessionMode[] = ['conversation', 'terminal']
const ICONS = { conversation: MessageSquareText, terminal: SquareTerminal }

interface SessionModeSwitchProps {
  terminal: TerminalInfo
  switchMode: ReturnType<typeof useTerminalActions>['switchMode']
}

/**
 * At the end of the tabs' row, for who may run terminals: an agent's session
 * as a conversation or as its terminal, the same session either way (on a
 * phone, icons only).
 */
export function SessionModeSwitch({
  terminal,
  switchMode,
}: SessionModeSwitchProps) {
  const { t } = useTranslation('mixing')
  return (
    <SegmentedTabs
      label={t('terminals.mode.label')}
      options={MODES}
      value={
        switchMode.isPending
          ? (switchMode.variables?.mode ?? terminal.mode)
          : terminal.mode
      }
      onChange={(mode) => {
        if (mode !== terminal.mode) switchMode.mutate({ id: terminal.id, mode })
      }}
      optionLabel={(mode) => t(`terminals.mode.${mode}`)}
      optionIcon={(mode) => ICONS[mode]}
      testId="mixing-session-mode"
      size="sm"
    />
  )
}
