import { mkdirSync } from 'node:fs'

import { ownPluginFolder } from './ownPluginFolder'
import { callEngine } from '../../engine/callEngine'
import { readHostFxSettings } from '../../settings/readHostFxSettings'

/** Tells the engine which folders it searches besides the standard ones: Church Hub's own, then those an administrator added. */
export async function syncPluginFolders(): Promise<void> {
  const own = ownPluginFolder()
  mkdirSync(own, { recursive: true })
  await callEngine('fx.setPluginFolders', {
    folders: [own, ...readHostFxSettings().pluginFolders],
  })
}
