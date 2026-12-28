import type { SceneFamily } from './types'
import { consoleLayout } from '../../console/consoleLayout'
import { MixingInputError } from '../../console/mixingErrors'
import { stripPath } from '../../console/mixValueAddress'
import { parseTargetKey } from '../../parseTargetKey'

/**
 * A strip as the scene names it (`ch/05`, `main/st`, `lr`, `fx/2`, `headamp/004`): from its key (`channel:5`,
 * `main`, `fx:2`, `headamp:4`) or already a path.
 */
export function sceneStripKey(family: SceneFamily, key: string): string {
  if (key.includes('/')) return key.replace(/^\//, '')
  const target = parseTargetKey(key)
  switch (target.kind) {
    case 'fx':
      return `fx/${target.number}`
    case 'headamp':
      return consoleLayout(family).headampId(target.number)
    case 'send':
    case 'console':
    case 'hostfx':
    case 'broadcast':
    case 'mixer':
      throw new MixingInputError(
        `${key} is not a strip: name one like channel:5, bus:1, dca:1, fx:1 or main`,
      )
    default:
      return stripPath(family, target)
  }
}
