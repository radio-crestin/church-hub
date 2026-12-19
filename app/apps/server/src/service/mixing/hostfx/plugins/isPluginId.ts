/** Whether an effect id names an installed plug-in (`vst3:…`, `clap:…`) rather than a built-in effect. */
export function isPluginId(effect: string): boolean {
  return effect.startsWith('vst3:') || effect.startsWith('clap:')
}
