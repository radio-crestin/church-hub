/**
 * The audio process's name (app/tauri/crates/church-hub-audio): the only
 * program that opens sound cards (docs/audio-process.md).
 */
export const AUDIO_PROCESS_BINARY = 'church-hub-audio'

/**
 * Its file in app/tauri/bin for a target triple, named as Tauri's
 * `externalBin` wants it (`church-hub-audio-<triple>[.exe]`).
 */
export function audioProcessFile(triple: string): string {
  const extension = triple.includes('windows') ? '.exe' : ''
  return `${AUDIO_PROCESS_BINARY}-${triple}${extension}`
}
