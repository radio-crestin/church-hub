import type {
  AgentPaneLayoutChange,
  AgentPaneSection,
} from '../paneLayoutTypes'

/** The sections as agent_pane_set_layout saves them: each changed as named, in the new order if one is given. */
export function applyPaneSectionChanges(
  sections: AgentPaneSection[],
  { sections: changes = [], order = [] }: AgentPaneLayoutChange,
): AgentPaneSection[] {
  const changed = sections.map((section) => ({
    ...section,
    ...changes.find((change) => change.id === section.id),
  }))
  return [
    ...order.flatMap((id) => changed.filter((section) => section.id === id)),
    ...changed.filter((section) => !order.includes(section.id)),
  ]
}
