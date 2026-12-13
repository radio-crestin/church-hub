import type { VideoEncoder } from '../types'

/** The VA-API render node: the first GPU on Linux. */
const VAAPI_DEVICE = '/dev/dri/renderD128'

/** Each encoder's own flags for live streaming: constant bit rate, no lag. */
const TUNING: Record<VideoEncoder, string[]> = {
  h264_videotoolbox: ['-realtime', '1'],
  h264_nvenc: [
    '-preset',
    'p4',
    '-tune',
    'll',
    '-rc',
    'cbr',
    '-no-scenecut',
    '1',
  ],
  h264_qsv: ['-preset', 'veryfast'],
  h264_amf: ['-usage', 'lowlatency', '-rc', 'cbr'],
  h264_mf: [
    '-hw_encoding',
    '1',
    '-rate_control',
    'cbr',
    '-scenario',
    'live_streaming',
  ],
  h264_vaapi: ['-rc_mode', 'CBR'],
  libx264: [
    '-preset',
    'veryfast',
    '-tune',
    'zerolatency',
    '-sc_threshold',
    '0',
  ],
}

export interface EncoderArgs {
  /** Before the inputs (the VA-API device). */
  global: string[]
  /** The video encoding, after the inputs. */
  output: string[]
}

/**
 * The video encoding: `encoder` at `bitrateKbps`, a keyframe every 2 s
 * (forced too, so hardware encoders that pick their own still give one),
 * so the 4 s HLS segments cut cleanly and YouTube gets what it asks for.
 * `filters` (scaling) run before the frames go to the encoder.
 */
export function videoEncoderArgs(
  encoder: VideoEncoder,
  {
    bitrateKbps,
    fps,
    filters,
  }: { bitrateKbps: number; fps: number; filters: string[] },
): EncoderArgs {
  const vaapi = encoder === 'h264_vaapi'
  // NV12 is what every hardware encoder takes (VA-API from GPU memory).
  const pixels = encoder === 'libx264' ? 'format=yuv420p' : 'format=nv12'
  const chain = vaapi ? [...filters, pixels, 'hwupload'] : [...filters, pixels]
  return {
    global: vaapi ? ['-vaapi_device', VAAPI_DEVICE] : [],
    output: [
      '-vf',
      chain.join(','),
      // Limited (TV) range, as YouTube and every player expect.
      '-color_range',
      'tv',
      '-c:v',
      encoder,
      ...TUNING[encoder],
      '-b:v',
      `${bitrateKbps}k`,
      '-maxrate',
      `${bitrateKbps}k`,
      '-bufsize',
      `${bitrateKbps * 2}k`,
      '-g',
      String(fps * 2),
      '-keyint_min',
      String(fps * 2),
      '-force_key_frames',
      'expr:gte(t,n_forced*2)',
    ],
  }
}
