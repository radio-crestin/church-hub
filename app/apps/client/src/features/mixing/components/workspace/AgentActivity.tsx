import { Sparkles } from 'lucide-react'
import { useEffect, useState } from 'react'
import { useTranslation } from 'react-i18next'

import { useMixChanges } from '../../hooks/useMixChanges'

/** An agent counts as mixing for this long after its last change. */
const ACTIVE_MS = 2 * 60_000

interface AgentActivityProps {
  onOpen: () => void
}

/** "AI is mixing", grey and still, while an agent has made changes in the last two minutes; opens the agent pane. */
export function AgentActivity({ onOpen }: AgentActivityProps) {
  const { t } = useTranslation('mixing')
  const changes = useMixChanges(true)
  const lastAi = changes.data?.pages[0]?.changes.find(
    (change) => change.source === 'ai',
  )
  const [now, setNow] = useState(() => Date.now())
  const until = lastAi ? lastAi.at + ACTIVE_MS : 0

  useEffect(() => {
    setNow(Date.now())
    const left = until - Date.now()
    if (left <= 0) return
    const timer = setTimeout(() => setNow(Date.now()), left)
    return () => clearTimeout(timer)
  }, [until])

  if (until <= now) return null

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
