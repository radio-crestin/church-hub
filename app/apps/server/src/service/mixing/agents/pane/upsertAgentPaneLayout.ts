import type {
  AgentPaneLayout,
  AgentPaneSection,
  AgentPaneSectionId,
} from './agentPaneLayout'
import {
  AGENT_PANE_LAYOUT_KEY,
  completeSections,
  readAgentPaneLayout,
} from './readAgentPaneLayout'
import { deleteSetting, upsertSetting } from '../../../settings'
import { mixingLogger } from '../../logger'
import { emitMixingEvent } from '../../mixingEvents'

export type AgentPaneSectionChange = Pick<AgentPaneSection, 'id'> &
  Partial<Omit<AgentPaneSection, 'id'>>

export interface AgentPaneLayoutChange {
  /** What changes in each section named; the others stay as they are. */
  sections?: AgentPaneSectionChange[]
  /** The new order: these first, as given, then the rest in theirs. */
  order?: AgentPaneSectionId[]
  /** Back to the default first. */
  reset?: boolean
}

/** Saves the change: each section keeps what it does not change, and its place in the order unless `order` moves it. */
export function upsertAgentPaneLayout({
  sections: changes = [],
  order = [],
  reset = false,
}: AgentPaneLayoutChange): AgentPaneLayout {
  if (reset) deleteSetting('app_settings', AGENT_PANE_LAYOUT_KEY)
  const changed = readAgentPaneLayout().sections.map((section) => ({
    ...section,
    ...changes.find((change) => change.id === section.id),
  }))
  const sections = completeSections([
    ...order.flatMap((id) => changed.filter((section) => section.id === id)),
    ...changed,
  ])
  if (changes.length > 0 || order.length > 0) {
    const result = upsertSetting('app_settings', {
      key: AGENT_PANE_LAYOUT_KEY,
      value: JSON.stringify({ sections }),
    })
    if (!result.success) {
      throw new Error(`Saving the agent pane layout failed: ${result.error}`)
    }
  }
  mixingLogger.info('The agent pane layout changed', { sections })
  emitMixingEvent({ type: 'agent_pane' })
  return { sections }
}
