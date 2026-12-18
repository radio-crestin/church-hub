import { ceilingSection } from './ceilingSection'
import { coverageProblems } from './coverageProblems'
import { crossingEdges } from './crossingEdges'
import { signedArea } from './polygon'
import type { Section } from './Section'
import { spanProblems } from './spanProblems'
import type { Point2, RoomGeometryInput } from '../types'

/** A room description checked: its floor made counter-clockwise, its sections, and what is wrong with it. */
export interface ValidatedGeometry {
  floor: Point2[]
  /** The floor was given clockwise and was turned round. */
  reversed: boolean
  sections: Section[]
  problems: string[]
  warnings: string[]
}

/** Checks a room description; the floor and ceiling coverage are only checked once everything else is right. */
export function validateGeometry(input: RoomGeometryInput): ValidatedGeometry {
  const problems: string[] = []
  const warnings: string[] = []
  let floor = input.floor.map((p) => ({ x: p.x, y: p.y }))
  if (floor.length < 3) problems.push('floor needs at least 3 corners')
  const floorArea = Math.abs(signedArea(floor))
  if (floor.length >= 3 && floorArea < 0.5) {
    problems.push(`floor area is only ${floorArea.toFixed(2)} m²`)
  }
  problems.push(...spanProblems(input))
  const reversed = signedArea(floor) < 0
  if (reversed) floor = floor.reverse()
  problems.push(...crossingEdges(floor))
  if (input.walls && input.walls.length > input.floor.length) {
    problems.push(
      `walls has ${input.walls.length} entries but the floor has only ${input.floor.length} edges`,
    )
  }

  const sections: Section[] = []
  const ids = new Set<string>()
  if (!input.ceiling.length) problems.push('ceiling needs at least one section')
  for (const spec of input.ceiling) {
    if (ids.has(spec.id)) {
      problems.push(`two ceiling sections share the id "${spec.id}"`)
    }
    ids.add(spec.id)
    const section = ceilingSection(spec, floor, problems, warnings)
    if (section) sections.push(section)
  }
  if (!problems.length) {
    problems.push(...coverageProblems(floor, sections, floorArea))
  }
  return { floor, reversed, sections, problems, warnings }
}
