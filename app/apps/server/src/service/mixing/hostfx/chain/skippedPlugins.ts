import { isPluginId } from '../plugins/isPluginId'
import { readHostFxSettings } from '../settings/readHostFxSettings'
import type { ChainEffect } from '../types'

/** The chain's installed plug-ins the engine doesn't get while plug-ins are off on this computer (their ids). */
export function skippedPlugins(chain: ChainEffect[]): string[] {
  if (readHostFxSettings().pluginsAllowed) return []
  return chain.filter((e) => isPluginId(e.effect)).map((e) => e.id)
}
