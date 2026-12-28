import { hasOwnInput } from './hasOwnInput'
import { isConsoleConnected } from '../follow/isConsoleConnected'
import type { BroadcastConfig } from '../types'

/** The mix has something to run on: a sound input of this computer's own, or the console it reads from is connected. */
export const mixCanRun = (config: BroadcastConfig): boolean =>
  isConsoleConnected() || hasOwnInput(config)
