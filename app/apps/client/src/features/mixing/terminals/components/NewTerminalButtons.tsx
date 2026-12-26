import { Bot, ChevronDown, Code, Plus, SquareTerminal } from 'lucide-react'
import { useTranslation } from 'react-i18next'

import { ActionMenu } from '~/ui/menu'
import { BarIconButton } from '../../components/workspace/BarIconButton'
import { TERMINAL_AGENTS, type TerminalAgent } from '../types'
import { lastAgent } from '../utils/lastAgent'
import { tabShortcutKeys } from '../utils/tabShortcut'

const ICONS = { 'claude-code': Bot, codex: Code, shell: SquareTerminal }

interface NewTerminalButtonsProps {
  /** Starts the kind chosen, or the last one again. */
  onNew: (agent?: TerminalAgent) => void
  starting: boolean
  isMissing: (agent: TerminalAgent) => boolean
}

/** After the tabs: + starts the kind used last at once, the arrow offers each kind. */
export function NewTerminalButtons({
  onNew,
  starting,
  isMissing,
}: NewTerminalButtonsProps) {
  const { t } = useTranslation('mixing')
  const last = lastAgent()
  const hint = (agent: TerminalAgent) => {
    if (isMissing(agent)) return t('terminals.new.notInstalled')
    return agent === last ? t('terminals.new.withPlus') : undefined
  }
  return (
    <div className="flex shrink-0 items-center">
      <BarIconButton
        label={t('terminals.new.start', {
          agent: t(`terminals.agents.${last}`),
          shortcut: tabShortcutKeys().new,
        })}
        testId="mixing-terminal-new"
        disabled={starting}
        onClick={() => onNew()}
      >
        <Plus size={16} strokeWidth={1.5} aria-hidden />
      </BarIconButton>
      <ActionMenu
        label={t('terminals.new.choose')}
        testId="mixing-terminal-new-menu"
        icon={ChevronDown}
        size="compact"
        align="start"
        items={TERMINAL_AGENTS.map((agent) => {
          const Icon = ICONS[agent]
          return {
            id: agent,
            label: t(`terminals.agents.${agent}`),
            description: hint(agent),
            icon: <Icon size={16} strokeWidth={1.5} aria-hidden />,
            disabled: starting,
            onSelect: () => onNew(agent),
            testId: `mixing-terminal-new-${agent}`,
          }
        })}
      />
    </div>
  )
}
