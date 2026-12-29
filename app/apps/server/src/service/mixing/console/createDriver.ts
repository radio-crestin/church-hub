import { dirname, join } from 'node:path'
import {
  type ConsoleDriver,
  fileSceneStores,
  MockDriver,
  WingDriver,
  X32Driver,
  XairDriver,
} from '@church-hub/mixer-osc'

import { getDatabasePath } from '../../../utils/paths'
import type { ConsoleKind } from '../types'

/** The driver for a console. Each practice mixer keeps its scene next to the database (`mixing/mock/<host>.scn`: `practice.scn`, `practice-2.scn`). */
export function createDriver(kind: ConsoleKind): ConsoleDriver {
  switch (kind) {
    case 'xair':
      return new XairDriver()
    case 'x32':
      return new X32Driver()
    case 'wing':
      return new WingDriver()
    case 'practice':
      return new MockDriver(
        fileSceneStores(join(dirname(getDatabasePath()), 'mixing', 'mock')),
      )
  }
}
