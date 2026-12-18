import type { PlaybookStep } from '../types'

const STEP_HEADING = /^###\s+(?:Step\s+)?(\d+)\s*[.:)]\s*(.*)$/i
const LABEL = /^\s*(?:\*\*)?(Agent|User|You)\s*:\s*(?:\*\*)?\s*(?:\*\*)?/i

/** The "### 1. Title" steps, each split into its Agent, User and other parts. */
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
  let target: keyof typeof parts = 'notes'
  for (const line of lines) {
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
  }
}
