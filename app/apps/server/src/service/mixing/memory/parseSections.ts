import { trimBlank } from './trimBlank'
import type { GeneratedSection } from './types'

/** Splits a memory's markdown into the text before the first `## ` heading and its sections. */
export function parseSections(markdown: string): {
  preamble: string
  sections: GeneratedSection[]
} {
  const sections: GeneratedSection[] = []
  const preamble: string[] = []
  let current: { heading: string; lines: string[] } | null = null
  for (const line of markdown.replace(/\r\n/g, '\n').split('\n')) {
    const heading = /^## (.+?)\s*$/.exec(line)
    if (heading?.[1]) {
      if (current)
        sections.push({
          heading: current.heading,
          body: trimBlank(current.lines),
        })
      current = { heading: heading[1], lines: [] }
    } else if (current) {
      current.lines.push(line)
    } else {
      preamble.push(line)
    }
  }
  if (current)
    sections.push({ heading: current.heading, body: trimBlank(current.lines) })
  return { preamble: trimBlank(preamble), sections }
}
