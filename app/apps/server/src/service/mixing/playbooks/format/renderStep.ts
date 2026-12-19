import type { PlaybookStep } from '../types'

/** A step as markdown: "### n. Title", its fields, its notes, then the Agent and User lines. */
export function renderStep(step: PlaybookStep): string {
  const parts = [`### ${step.number}. ${step.title}`]
  const fields = [
    step.mixer && `**Mixer:** ${step.mixer}`,
    step.check && `**Check:** ${step.check}`,
    step.opens && `**Opens:** ${step.opens}`,
    step.playbook && `**Playbook:** ${step.playbook}`,
  ].filter(Boolean)
  if (fields.length) parts.push(fields.join('\n'))
  if (step.notes) parts.push(step.notes)
  parts.push(`**Agent:** ${step.agent}`)
  if (step.user) parts.push(`**User:** ${step.user}`)
  return parts.join('\n\n')
}
