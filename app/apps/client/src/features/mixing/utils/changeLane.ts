import type { ChangeSource } from '../types'

/** The Changes view's lanes, top to bottom: people in Church Hub, the desk, agents, scenes and follow rules. */
export const LANES = ['people', 'desk', 'agents', 'automation'] as const

export type Lane = (typeof LANES)[number]

/** Which sources each lane shows. */
export const LANE_SOURCES: Record<Lane, ChangeSource[]> = {
  people: ['operator', 'undo'],
  desk: ['console'],
  agents: ['ai'],
  automation: ['automation'],
}

export function changeLane(source: ChangeSource): Lane {
  return LANES.find((lane) => LANE_SOURCES[lane].includes(source)) ?? 'people'
}
