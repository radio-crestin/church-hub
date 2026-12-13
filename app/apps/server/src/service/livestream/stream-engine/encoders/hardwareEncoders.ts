import type { VideoEncoder } from '../types'

/**
 * The GPU / hardware H.264 encoders worth trying on each OS, in order: the
 * first that encodes a test clip is used, so the CPU stays free. libx264 (the
 * processor) only when none works.
 */
const BY_PLATFORM: Record<string, VideoEncoder[]> = {
  darwin: ['h264_videotoolbox'],
  win32: ['h264_nvenc', 'h264_qsv', 'h264_amf', 'h264_mf'],
  linux: ['h264_nvenc', 'h264_vaapi'],
}

export function hardwareEncoders(): VideoEncoder[] {
  return BY_PLATFORM[process.platform] ?? []
}
