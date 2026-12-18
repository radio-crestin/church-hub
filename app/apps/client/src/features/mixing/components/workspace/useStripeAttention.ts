import { useTranslation } from 'react-i18next'

import { useSundayStatus } from '../../agents/hooks/usePlaybookStatus'
import { playbookSessionOf } from '../../agents/utils/playbookSessionOf'
import type { PaneLayout } from '../../hooks/usePaneLayout'
import { useWaitingSessions } from '../../terminals/hooks/useWaitingSessions'
import type { MixingPane, MixingView } from '../../types'

/**
 * Where a blue dot goes on the stripes: the Agents view while a session
 * waits on the person and it isn't open, and the agent pane while the
 * session running a playbook waits and the pane is shut.
 */
export function useStripeAttention(
  view: MixingView,
  layout: PaneLayout,
): {
  views: Partial<Record<MixingView, string>>
  panes: Partial<Record<MixingPane, string>>
} {
  const { t } = useTranslation('mixing')
  const waiting = useWaitingSessions()
  const sunday = useSundayStatus()
  const playbookSessions = new Set(
    [...(sunday.data?.playbooks ?? []), ...(sunday.data?.others ?? [])].map(
      playbookSessionOf,
    ),
  )
  const say = (agent: string) => t('terminals.waiting.attention', { agent })
  const any = waiting.at(-1)
  const inPane = waiting.filter((s) => playbookSessions.has(s.id)).at(-1)
  return {
    views: any && view !== 'agents' ? { agents: say(any.label) } : {},
    panes: inPane && !layout.agent ? { agent: say(inPane.label) } : {},
  }
}
