import { z } from 'zod'

import {
  type AgentPaneLayout,
  type AgentPaneSection,
  agentPaneSectionSchema,
  DEFAULT_AGENT_PANE_LAYOUT,
} from './agentPaneLayout'
import { getSetting } from '../../../settings'
import { mixingLogger } from '../../logger'

/** This computer's layout (app_settings, never synced: one screen's choice). */
export const AGENT_PANE_LAYOUT_KEY = 'mixing_agent_pane_layout'

const storedSchema = z.object({ sections: z.array(agentPaneSectionSchema) })

/** Every section once, in the order given, any missing one where the default has it at the end. */
export function completeSections(
  sections: AgentPaneSection[],
): AgentPaneSection[] {
  const seen = new Set<string>()
  const unique = sections.filter(
    (section) => !seen.has(section.id) && seen.add(section.id),
  )
  return [
    ...unique,
    ...DEFAULT_AGENT_PANE_LAYOUT.sections.filter(
      (section) => !seen.has(section.id),
    ),
  ]
}

/** The saved layout, or the default when none is saved. */
export function readAgentPaneLayout(): AgentPaneLayout {
  const value = getSetting('app_settings', AGENT_PANE_LAYOUT_KEY)?.value
  if (!value) return DEFAULT_AGENT_PANE_LAYOUT
  const parsed = storedSchema.safeParse(JSON.parse(value))
  if (!parsed.success) {
    mixingLogger.error('The saved agent pane layout is not valid', {
      error: parsed.error.message,
    })
    return DEFAULT_AGENT_PANE_LAYOUT
  }
  return { sections: completeSections(parsed.data.sections) }
}
