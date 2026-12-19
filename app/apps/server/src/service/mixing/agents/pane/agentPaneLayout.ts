import { z } from 'zod'

/** The agent pane's sections: agents' proposals, the Sunday's playbooks, what agents changed, the pages they made. */
export const AGENT_PANE_SECTIONS = [
  'proposals',
  'playbooks',
  'changes',
  'pages',
] as const

export type AgentPaneSectionId = (typeof AGENT_PANE_SECTIONS)[number]

export const agentPaneSectionSchema = z.object({
  id: z.enum(AGENT_PANE_SECTIONS),
  place: z
    .enum(['top', 'bottom'])
    .describe(
      'top: in the pane from its top; bottom: in its own half under the top, scrolled apart',
    ),
  open: z.boolean().describe('false: only its title shows, collapsed'),
  shown: z.boolean().describe('false: hidden from the pane'),
})

export type AgentPaneSection = z.infer<typeof agentPaneSectionSchema>

/** The sections in the order they show, each one's place, whether it is open and shown. */
export interface AgentPaneLayout {
  sections: AgentPaneSection[]
}

/** Agents' proposals (what waits on the person) and the playbooks on top, what agents changed below them in a half of its own, the pages collapsed under it. */
export const DEFAULT_AGENT_PANE_LAYOUT: AgentPaneLayout = {
  sections: [
    { id: 'proposals', place: 'top', open: true, shown: true },
    { id: 'playbooks', place: 'top', open: true, shown: true },
    { id: 'changes', place: 'bottom', open: true, shown: true },
    { id: 'pages', place: 'bottom', open: false, shown: true },
  ],
}
