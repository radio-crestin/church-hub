import { formatClock } from './formatClock'
import type { Section } from './types'

/** "Sound in 3 sections: 0:12.0–4:30.0, …"; one section: "Sound in 1 section: …". */
export function sectionsLine(
  sections: Array<Pick<Section, 'startMs' | 'endMs' | 'loudest'>>,
  more = 0,
  word = 'Sound',
): string {
  const count = sections.length + more
  const list = sections
    .map(
      (s) =>
        `${formatClock(s.startMs)}–${formatClock(s.endMs)}${s.loudest ? ' (loudest)' : ''}`,
    )
    .join(', ')
  return `${word} in ${count} ${count === 1 ? 'section' : 'sections'}: ${list}${more ? `, and ${more} shorter` : ''}.`
}
