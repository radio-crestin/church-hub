import { srtCallerUrl } from './srtCallerUrl'
import type { ObsRequester } from '../../obs/obsRequester'

/** Creates one feed as a Media Source reading the mix's SRT port, in `sceneName`; the backup starts muted. */
export async function createObsFeed(
  obs: ObsRequester,
  sceneName: string,
  inputName: string,
  port: number,
  muted: boolean,
): Promise<void> {
  await obs.request('CreateInput', {
    sceneName,
    inputName,
    inputKind: 'ffmpeg_source',
    inputSettings: {
      is_local_file: false,
      input: srtCallerUrl(port),
      input_format: 'mpegts',
      reconnect_delay_sec: 1,
      restart_on_activate: false,
      close_when_inactive: false,
      hw_decode: false,
    },
  })
  if (muted) await obs.request('SetInputMute', { inputName, inputMuted: true })
}
