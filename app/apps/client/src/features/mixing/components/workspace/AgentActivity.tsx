import { Sparkles } from 'lucide-react'
import { useTranslation } from 'react-i18next'

import { useAgentIsMixing } from '../../hooks/useAgentIsMixing'

interface AgentActivityProps {
  onOpen: () => void
}

/** "AI is mixing", grey and still, while an agent has made changes in the last two minutes; opens the agent pane. */
export function AgentActivity({ onOpen }: AgentActivityProps) {
  const { t } = useTranslation('mixing')
  if (!useAgentIsMixing()) return null

  return (
    <button
      type="button"
      onClick={onOpen}
      aria-label={t('bar.agentMixing')}
      data-testid="mixing-agent-activity"
      className="flex h-8 shrink-0 items-center gap-1.5 rounded-lg px-2 text-sm text-fg-label hover:bg-hover hover:text-fg focus:outline-none focus-visible:ring-1 focus-visible:ring-focus max-md:h-11"
    >
      <Sparkles aria-hidden="true" strokeWidth={1.5} className="h-4 w-4" />
      <span className="max-2xl:sr-only">{t('bar.agentMixing')}</span>
    </button>
  )
}
