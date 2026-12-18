import type { AgentPaneSection, AgentPaneSectionId } from '../paneLayoutTypes'

/** The sections' new order, the one moved swapped with its neighbour in the same half (delta -1: up, 1: down); empty when it has none. */
export function moveSection(
  sections: AgentPaneSection[],
  id: AgentPaneSection['id'],
  delta: -1 | 1,
): AgentPaneSectionId[] {
  const index = sections.findIndex((section) => section.id === id)
  const place = sections[index].place
  const others = sections
    .map((section, i) => ({ section, i }))
    .filter(({ section }) => section.place === place && section.shown)
  const at = others.findIndex(({ i }) => i === index)
  const neighbour = others[at + delta]
  if (!neighbour) return []
  const order = sections.map((section) => section.id)
  order[index] = order[neighbour.i]
  order[neighbour.i] = id
  return order
}
