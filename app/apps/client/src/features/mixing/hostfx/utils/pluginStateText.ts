import type { TFunction } from 'i18next'

import { engineText } from './engineText'
import type { PluginState } from '../types'

const STATES = ['loading', 'running', 'crashed', 'failed', 'not installed']

/**
 * An installed plug-in's state in a running chain, as a sentence in the
 * person's language, with the engine's reason when it crashed or failed; a
 * state the app doesn't know is shown as the server said it.
 */
export function pluginStateText(
  plugin: PluginState & { restarting?: boolean },
  t: TFunction,
): string {
  if (!STATES.includes(plugin.state)) return plugin.message ?? plugin.state
  const state =
    plugin.state === 'crashed' && plugin.restarting
      ? 'restarting'
      : plugin.state.replace(' installed', 'Installed')
  const text = t(`hostFx.plugin.states.${state}`)
  const why =
    (plugin.state === 'crashed' || plugin.state === 'failed') && plugin.message
  return why ? `${text}. ${engineText(why, t)}` : text
}
