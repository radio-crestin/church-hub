import type { VideoEncoderName } from '../../types'

/** The encoders' own names, as their makers write them. */
export const ENCODER_NAMES: Record<VideoEncoderName, string> = {
  h264_videotoolbox: 'Apple VideoToolbox',
  h264_nvenc: 'NVIDIA NVENC',
  h264_qsv: 'Intel Quick Sync',
  h264_amf: 'AMD AMF',
  h264_mf: 'Windows Media Foundation',
  h264_vaapi: 'VA-API',
  libx264: 'x264',
}
