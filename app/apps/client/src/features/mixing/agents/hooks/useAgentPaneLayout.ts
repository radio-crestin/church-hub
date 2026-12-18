import { useQueryClient } from '@tanstack/react-query'

import { useMixingTool } from './useMixingTool'
import { useMixingToolAction } from './useMixingToolAction'
import { agentQueryKey } from '../constants'
import type { AgentPaneLayout, AgentPaneLayoutChange } from '../paneLayoutTypes'
import { applyPaneSectionChanges } from '../utils/applyPaneSectionChanges'

/**
 * The agent pane's layout on this computer, as the user or an agent set it
 * (agent_pane_layout), `change` to set it (shown at once, then saved) and
 * `reset` to go back to the default.
 */
export function useAgentPaneLayout() {
  const queryClient = useQueryClient()
  const queryKey = agentQueryKey('agent_pane', 'agent_pane_layout', {})
  const layout = useMixingTool<AgentPaneLayout>(
    'agent_pane',
    'agent_pane_layout',
  )
  const save = useMixingToolAction<AgentPaneLayoutChange>(
    'agent_pane',
    'agent_pane_set_layout',
    { holds: queryKey },
  )
  const change = (layoutChange: AgentPaneLayoutChange) => {
    queryClient.setQueryData<AgentPaneLayout>(
      queryKey,
      (shown) =>
        shown && {
          sections: applyPaneSectionChanges(shown.sections, layoutChange),
        },
    )
    save.mutate(layoutChange)
  }
  const reset = () => save.mutate({ reset: true })
  return { sections: layout.data?.sections, change, reset }
}
