import { saveSwitchedOff } from '../gate/switchedOff'

/** The switch of an automation that has none where it is kept: this computer's (mayRun). */
export const switchHere = (key: string, enabled: boolean) =>
  saveSwitchedOff(key, !enabled)
