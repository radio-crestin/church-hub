import { avfoundationDevice } from '../devices/avfoundationDevice'
import { MAC_FPS } from '../devices/captureInputArgs'

/** FFmpeg's input for one camera or microphone alone, the camera at its own size. */
export function deviceInputArgs(kind: 'video' | 'audio', id: string): string[] {
  if (process.platform === 'darwin') {
    return [
      '-framerate',
      MAC_FPS,
      ...avfoundationDevice(kind, id),
      '-f',
      'avfoundation',
      '-i',
      kind === 'video' ? 'default:none' : 'none:default',
    ]
  }
  if (process.platform === 'win32')
    return ['-f', 'dshow', '-i', `${kind}=${id}`]
  return ['-f', kind === 'video' ? 'v4l2' : 'pulse', '-i', id]
}
