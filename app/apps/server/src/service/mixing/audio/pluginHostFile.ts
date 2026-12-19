/**
 * The Host FX plug-in host (app/tauri/crates/plugin-host): one of the user's
 * installed VST3 or CLAP plug-ins per process, started by the audio process,
 * which finds it next to itself.
 */
export const PLUGIN_HOST_BINARY = 'church-hub-plugin-host'

/**
 * Its file in app/tauri/bin for a target triple, named as Tauri's
 * `externalBin` wants it (`church-hub-plugin-host-<triple>[.exe]`).
 */
export function pluginHostFile(triple: string): string {
  const extension = triple.includes('windows') ? '.exe' : ''
  return `${PLUGIN_HOST_BINARY}-${triple}${extension}`
}
