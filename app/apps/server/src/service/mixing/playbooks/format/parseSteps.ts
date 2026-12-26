import type { MixerKind } from '../../mixers/types'
import type { PlaybookCheckId } from '../checks/checkIds'
import { readStepPlace } from '../stepPlaces'
import type { PlaybookStep } from '../types'

const STEP_HEADING = /^###\s+(?:Step\s+)?(\d+)\s*[.:)]\s*(.*)$/i
const LABEL = /^\s*(?:\*\*)?(Agent|User|You)\s*:\s*(?:\*\*)?\s*(?:\*\*)?/i
/** A one-line field of a step: `**Mixer:** console`. */
const FIELD = /^\s*\*\*(Mixer|Check|Opens|Playbook)\s*:\s*\*\*\s*(.*?)\s*$/i

/**
 * The "### 1. Title" steps, each split into its Agent, User and other
 * parts, and its one-line fields (Mixer, Check, Opens, Playbook).
 */
export function parseSteps(text: string | null): PlaybookStep[] {
  if (!text) return []
  const steps: PlaybookStep[] = []
  let current: { number: number; title: string; lines: string[] } | null = null
  for (const line of text.split(/\r?\n/)) {
    const heading = STEP_HEADING.exec(line)
    if (heading) {
      if (current) steps.push(parseStep(current))
      current = {
        number: Number(heading[1]),
        title: (heading[2] ?? '').trim(),
        lines: [],
      }
    } else {
      current?.lines.push(line)
    }
  }
  if (current) steps.push(parseStep(current))
  return steps
}

function parseStep({
  number,
  title,
  lines,
}: {
  number: number
  title: string
  lines: string[]
}): PlaybookStep {
  const parts: Record<'agent' | 'user' | 'notes', string[]> = {
    agent: [],
    user: [],
    notes: [],
  }
  const fields: Record<string, string> = {}
  let target: keyof typeof parts = 'notes'
  for (const line of lines) {
    const field = FIELD.exec(line)
    if (field) {
      fields[field[1]!.toLowerCase()] = field[2]!.toLowerCase()
      continue
    }
    const label = LABEL.exec(line)
    if (label) {
      target = label[1]?.toLowerCase() === 'agent' ? 'agent' : 'user'
      parts[target].push(line.slice(label[0].length))
    } else {
      parts[target].push(line)
    }
  }
  const text = (key: keyof typeof parts) => parts[key].join('\n').trim()
  return {
    number,
    title,
    agent: text('agent'),
    ...(text('user') && { user: text('user') }),
    ...(text('notes') && { notes: text('notes') }),
    // Kept as written: validatePlaybook names a value it doesn't know.
    ...(fields.mixer && { mixer: fields.mixer as MixerKind }),
    ...(fields.check && { check: fields.check as PlaybookCheckId }),
    ...(fields.opens && { opens: readStepPlace(fields.opens) }),
    ...(fields.playbook && { playbook: fields.playbook }),
  }
}
