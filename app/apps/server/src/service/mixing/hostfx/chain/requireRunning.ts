import { PLUGIN_LOAD_MS, type PluginState } from './waitForPlugin'
import { MixingInputError } from '../../console/mixingErrors'
import { text } from '../../planText/planText'

/** Refuses unless the plug-in runs: its presets and parameters need it loaded. */
export function requireRunning(state: PluginState): void {
  if (state.state === 'running') return
  const loading = state.state === 'loading'
  const why = loading
    ? `is still loading after ${PLUGIN_LOAD_MS / 1000} s`
    : `${state.state}${state.message ? `: ${state.message}` : ''}`
  throw new MixingInputError(
    `${state.name} ${why}. host_fx_slots shows its state${loading ? '' : '; host_fx_set with restart: true starts it again'}.`,
    text(loading ? 'refused.pluginLoading' : 'refused.pluginStopped', {
      name: state.name,
    }),
  )
}
