/** The agent pane's sections (agent_pane_layout). */
export type AgentPaneSectionId = 'playbooks' | 'proposals' | 'changes' | 'pages'

export interface AgentPaneSection {
  id: AgentPaneSectionId
  /** bottom: a half of its own, under the top one, scrolled apart. */
  place: 'top' | 'bottom'
  open: boolean
  shown: boolean
}

export interface AgentPaneLayout {
  /** In the order they show. */
  sections: AgentPaneSection[]
}

/** What agent_pane_set_layout changes in one section. */
export type AgentPaneSectionChange = Pick<AgentPaneSection, 'id'> &
  Partial<Omit<AgentPaneSection, 'id'>>

/** agent_pane_set_layout's input. */
export interface AgentPaneLayoutChange {
  sections?: AgentPaneSectionChange[]
  /** The new order: these first, then the rest in theirs. */
  order?: AgentPaneSectionId[]
  reset?: boolean
}
