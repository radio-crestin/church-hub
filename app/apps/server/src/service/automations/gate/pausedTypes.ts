import { readList } from './readList'
import { saveList } from './saveList'
import { AUTOMATION_TYPES, type AutomationType } from '../types'

/** This computer's paused groups: none of their automations does anything. */
const KEY = 'automations_paused'

export function readPausedTypes(): AutomationType[] {
  const paused = readList(KEY)
  return AUTOMATION_TYPES.filter((type) => paused.includes(type))
}

export const isPaused = (type: AutomationType) =>
  readPausedTypes().includes(type)

export const savePausedTypes = (types: AutomationType[]) => saveList(KEY, types)
