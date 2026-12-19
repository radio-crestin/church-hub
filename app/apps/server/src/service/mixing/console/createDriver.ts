import { dirname, join } from 'node:path'
import {
  fileSceneStores,
  MockDriver,
  X32Driver,
  XairDriver,
} from '@church-hub/mixer-osc'

import { getDatabasePath } from '../../../utils/paths'
import type { ConsoleKind } from '../types'

/** The driver for a console. Each practice mixer keeps its scene next to the database (`mixing/mock/<host>.scn`: `practice.scn`, `practice-2.scn`). */
export function createDriver(kind: ConsoleKind): X32Driver {
  if (kind === 'xair') return new XairDriver()
  if (kind === 'x32') return new X32Driver()
  return new MockDriver(
    fileSceneStores(join(dirname(getDatabasePath()), 'mixing', 'mock')),
  )
}
