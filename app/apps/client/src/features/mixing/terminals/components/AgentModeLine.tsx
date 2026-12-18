import { Link } from '@tanstack/react-router'
import { useTranslation } from 'react-i18next'

import { useAgentPermissionModes } from '../../agents/hooks/useAgentPermissionModes'

interface AgentModeLineProps {
  agent: 'claude-code' | 'codex'
}

/**
 * How much the agent will do without asking: the mode Settings › Mixing ›
 * AI agents sets for it (its flags go on the command line), and the way there.
 */
export function AgentModeLine({ agent }: AgentModeLineProps) {
  const { t } = useTranslation('mixing')
  const { modes } = useAgentPermissionModes()
  const key = agent === 'claude-code' ? 'claudeCode' : 'codex'
  const mode = modes.data?.[key]
  return (
    <div className="flex flex-col gap-1" data-testid="mixing-terminal-mode">
      {mode && (
        <p className="text-sm text-fg">
          <span data-testid="mixing-terminal-mode-label">
            {t(`agents.permissions.modes.${key}.${mode}.label`)}
          </span>
          <span className="text-fg-hint">
            {' · '}
            {t(`agents.permissions.modes.${key}.${mode}.description`)}
          </span>
        </p>
      )}
      <Link
        to="/settings/mixing/agents"
        data-testid="mixing-terminal-mode-open"
        className="w-fit rounded text-sm text-fg-label underline-offset-2 hover:text-fg hover:underline focus:outline-none focus-visible:ring-1 focus-visible:ring-focus max-md:py-2.5"
      >
        {t('terminals.new.modeOpen')}
      </Link>
    </div>
  )
}
