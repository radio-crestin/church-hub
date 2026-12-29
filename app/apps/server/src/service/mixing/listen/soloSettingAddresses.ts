import { mixerFamily } from '../family/mixerFamily'
import type { ConsoleKind } from '../types'

const SETTINGS = [
  '/config/solo/chmode',
  '/config/solo/busmode',
  '/config/solo/source',
  '/config/solo/level',
  '/config/solo/mute',
]

/** The console's solo settings a listen may change and puts back; a WING sets its mains' and its matrices' mode apart. */
export const soloSettingAddresses = (kind: ConsoleKind): string[] =>
  mixerFamily(kind) === 'wing'
    ? [...SETTINGS, '/config/solo/mainmode', '/config/solo/mtxmode']
    : SETTINGS
