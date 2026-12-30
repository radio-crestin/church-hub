import { obsMark } from '../../obs/owner/obsMark'

/** Where OBS reads the mix: the audio process's own feed on this computer. */
export const obsFeedUrl = (port: number) => `http://127.0.0.1:${port}/mix.wav`

/**
 * The Media Source's settings. The feed starts a fixed time behind, so nothing here may add a wait of its own: OBS
 * looks at no more of it than the WAV header (probing it took a second), and buffers the least that still lets it
 * keep what came at once.
 */
export const obsFeedSettings = (port: number) => ({
  is_local_file: false,
  input: obsFeedUrl(port),
  input_format: 'wav',
  ffmpeg_options: 'analyzeduration=1 probesize=4096',
  buffering_mb: 2,
  reconnect_delay_sec: 1,
  seekable: false,
  restart_on_activate: false,
  close_when_inactive: false,
  hw_decode: false,
  ...obsMark(),
})
