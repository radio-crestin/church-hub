import { isPaused } from './pausedTypes'
import { readSwitchedOff } from './switchedOff'
import type { AutomationType } from '../types'

/** Whether an automation may do its thing now: its group isn't paused, nor is it switched off on this computer. */
export const mayRun = (type: AutomationType, key: string) =>
  !isPaused(type) && !readSwitchedOff().has(key)
