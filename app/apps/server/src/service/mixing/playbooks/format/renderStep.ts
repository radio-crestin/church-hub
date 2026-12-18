import type { PlaybookStep } from '../types'

/** A step as markdown: "### n. Title", its notes, then the Agent and User lines. */
export function renderStep(step: PlaybookStep): string {
  const parts = [`### ${step.number}. ${step.title}`]
  if (step.notes) parts.push(step.notes)
  parts.push(`**Agent:** ${step.agent}`)
  if (step.user) parts.push(`**User:** ${step.user}`)
  return parts.join('\n\n')
}
