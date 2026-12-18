import type { ConsoleKind } from '../../types'
import type { ConsoleModel } from '../types'

export interface ModelLimits {
  channels: number
  buses: number
  dcas: number
  muteGroups: number
  /** Send/return FX slots (1-4 on both). */
  sendFx: number
  /** Insert-only FX slots (X32 5-8). */
  insertFx: number[]
  matrices: number
  /** Buses that feed FX 1-4 (the X32's default FX sources); X Air has FX sends instead. */
  fxBuses: number[]
  /** Buses can be summed into the main mix (subgroups). */
  subgroups: boolean
}

/** What each console family offers the setup. */
export const LIMITS: Record<ConsoleModel, ModelLimits> = {
  x32: {
    channels: 32,
    buses: 16,
    dcas: 8,
    muteGroups: 6,
    sendFx: 4,
    insertFx: [5, 6, 7, 8],
    matrices: 6,
    fxBuses: [13, 14, 15, 16],
    subgroups: true,
  },
  xair: {
    channels: 16,
    buses: 6,
    dcas: 4,
    muteGroups: 4,
    sendFx: 4,
    insertFx: [],
    matrices: 0,
    fxBuses: [],
    subgroups: false,
  },
}

/** The family a console is laid out as (the practice mixer is an X32). */
export function consoleModelOf(kind: ConsoleKind): ConsoleModel {
  return kind === 'xair' ? 'xair' : 'x32'
}
