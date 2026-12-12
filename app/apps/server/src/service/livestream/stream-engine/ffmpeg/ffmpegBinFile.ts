/**
 * The bundled FFmpeg's name: its own, so it never stands in for (or clashes
 * with) an ffmpeg the system has, and the firewall prompt names Church Hub.
 */
export const FFMPEG_BINARY = 'church-hub-ffmpeg'

/**
 * Its file in app/tauri/bin for a target triple, named as Tauri's
 * `externalBin` wants it (`church-hub-ffmpeg-<triple>[.exe]`).
 */
export function ffmpegBinFile(triple: string): string {
  const extension = triple.includes('windows') ? '.exe' : ''
  return `${FFMPEG_BINARY}-${triple}${extension}`
}
