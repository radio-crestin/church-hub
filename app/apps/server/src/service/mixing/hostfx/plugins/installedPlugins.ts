import type { CatalogView } from './types'
import { callEngine } from '../engine/callEngine'
import { readHostFxSettings } from '../settings/readHostFxSettings'

/** The installed plug-ins the engine's last scan found (never scans); null while an administrator hasn't allowed plug-ins. */
export async function installedPlugins(): Promise<CatalogView | null> {
  if (!readHostFxSettings().pluginsAllowed) return null
  return (await callEngine('fx.plugins', {})) as CatalogView
}
