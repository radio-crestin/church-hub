import { readPausedTypes } from './pausedTypes'
import { readSwitchedOff } from './switchedOff'

/** What a pause and the switches hold back on this computer, for the settings that show the same automations. */
export const gateState = () => ({
  paused: readPausedTypes(),
  off: [...readSwitchedOff()],
})
