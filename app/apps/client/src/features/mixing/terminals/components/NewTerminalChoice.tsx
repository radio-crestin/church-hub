import { Bot, Code, SquareTerminal } from 'lucide-react'
import { useTranslation } from 'react-i18next'

import { CopyButton } from '../../agents/components/connect/CopyButton'
import { INSTALL_HINTS } from '../constants'
import type { TerminalAgent } from '../types'

const ICONS = { 'claude-code': Bot, codex: Code, shell: SquareTerminal }

interface NewTerminalChoiceProps {
  agent: TerminalAgent
  /** Not installed on this computer. */
  missing: boolean
  onChoose: () => void
}

/** A kind of terminal to start; one that isn't installed shows the command that installs it. */
export function NewTerminalChoice({
  agent,
  missing,
  onChoose,
}: NewTerminalChoiceProps) {
  const { t } = useTranslation('mixing')
  const Icon = ICONS[agent]
  const command = missing && agent !== 'shell' ? INSTALL_HINTS[agent] : null
  return (
    <li className="rounded-lg border border-line">
      <button
        type="button"
        disabled={missing}
        onClick={onChoose}
        data-testid={`mixing-terminal-new-${agent}`}
        className="flex min-h-14 w-full items-center gap-3 rounded-lg px-3 py-2 text-left hover:bg-hover focus:outline-none focus-visible:ring-1 focus-visible:ring-focus disabled:hover:bg-transparent"
      >
        <Icon
          size={20}
          strokeWidth={1.5}
          aria-hidden
          className="shrink-0 text-fg-label"
        />
        <span className="min-w-0">
          <span className="block text-sm font-medium text-fg">
            {t(`terminals.agents.${agent}`)}
          </span>
          <span className="block text-sm text-fg-hint">
            {t(
              missing
                ? 'terminals.new.missing'
                : `terminals.new.about.${agent}`,
            )}
          </span>
        </span>
      </button>
      {command && (
        <div className="flex flex-wrap items-center gap-2 px-3 pb-3">
          <code className="min-w-0 flex-1 rounded-md bg-field px-2 py-1.5 font-mono text-xs break-words text-fg">
            {command}
          </code>
          <CopyButton text={command} />
        </div>
      )}
    </li>
  )
}
