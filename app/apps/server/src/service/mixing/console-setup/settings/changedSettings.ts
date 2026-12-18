import { diffScenes, getSceneSchema, mergeScene } from '@church-hub/mixer-osc'

import { overlaySettings } from './overlaySettings'
import { settingField } from './settingField'
import type { ConsoleKind } from '../../types'
import type { Setting } from '../types'

/**
 * The settings that change something on a console whose scene is `lines`,
 * each address once (its last value), in the order they were planned.
 */
export function changedSettings(
  lines: string[],
  settings: Setting[],
  kind: ConsoleKind,
): Setting[] {
  const overlay = overlaySettings(lines, settings, kind)
  const schema = getSceneSchema(kind === 'xair' ? 'xair' : 'x32')
  const changed = new Set(
    diffScenes(lines, mergeScene(lines, overlay.lines), schema).map(
      (c) => `${c.node}#${c.index}`,
    ),
  )
  const last = new Map(settings.map((s, i) => [s.address, i]))
  return settings.filter((s, i) => {
    const field = settingField(s.address, kind)
    return (
      last.get(s.address) === i &&
      field !== null &&
      changed.has(`${field.node}#${field.index}`)
    )
  })
}
