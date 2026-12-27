/** OBS input kinds that are cameras or other live video feeds (versions stripped). */
export const CAMERA_KINDS = new Set([
  'av_capture_input',
  'macos-avcapture',
  'macos-avcapture-fast',
  'dshow_input',
  'v4l2_input',
  'decklink-input',
  'ndi_source',
  'aja_source',
  'ffmpeg_source',
  'vlc_source',
  'syphon-input',
])

/** Camera kinds that play a file as often as a feed: with a local file they are media, not cameras. */
export const MEDIA_KINDS = new Set(['ffmpeg_source', 'vlc_source'])

/** Feeds that are as often an overlay (lyrics, slides, graphics) as a camera: cameras only while visible in a scene. */
export const FEED_KINDS = new Set(['ndi_source', 'ffmpeg_source', 'vlc_source'])

/** Other kinds with a picture that may carry sound too (a browser source's, a game's): not audio inputs. */
export const VIDEO_KINDS = new Set([
  'browser_source',
  'game_capture',
  'window_capture',
  'monitor_capture',
  'display_capture',
  'screen_capture',
  'xshm_input',
  'pipewire-desktop-capture-source',
  'pipewire-window-capture-source',
  'pipewire-screen-capture-source',
])

/**
 * Input kinds known to carry only sound. Not the gate: an input is an audio
 * input when OBS answers for its audio, so a plugin's kind (obs-asio's
 * asio_input_capture) counts too, unless it is a kind with a picture.
 */
export const AUDIO_KINDS = new Set([
  'coreaudio_input_capture',
  'coreaudio_output_capture',
  'sck_audio_capture',
  'wasapi_input_capture',
  'wasapi_output_capture',
  'wasapi_process_output_capture',
  'pulse_input_capture',
  'pulse_output_capture',
  'alsa_input_capture',
  'jack_output_capture',
  'pipewire_audio_capture',
])

/** Those that capture a sound card or a microphone, not what the computer itself plays. */
export const LIVE_AUDIO_KINDS = new Set([
  'coreaudio_input_capture',
  'wasapi_input_capture',
  'asio_input_capture',
  'pulse_input_capture',
  'alsa_input_capture',
  'jack_output_capture',
])

/** Those that capture everything the computer plays: OBS's "Desktop Audio". */
export const COMPUTER_AUDIO_KINDS = new Set([
  'coreaudio_output_capture',
  'sck_audio_capture',
  'wasapi_output_capture',
  'pulse_output_capture',
])

/** Names for the audio kinds in messages. */
export const KIND_NAMES: Record<string, string> = {
  wasapi_input_capture: 'WASAPI',
  wasapi_output_capture: 'WASAPI output',
  wasapi_process_output_capture: 'application audio',
  asio_input_capture: 'ASIO',
  coreaudio_input_capture: 'Core Audio',
  coreaudio_output_capture: 'Core Audio output',
  sck_audio_capture: 'ScreenCaptureKit',
  pulse_input_capture: 'PulseAudio',
  pulse_output_capture: 'PulseAudio output',
  alsa_input_capture: 'ALSA',
  jack_output_capture: 'JACK',
  pipewire_audio_capture: 'PipeWire',
}

/** OBS's Render Delay filter. */
export const RENDER_DELAY_KIND = 'gpu_delay'

/** obs-websocket's answer to an audio request for an input without audio ("does not support audio"). */
export const NO_AUDIO = 604

/** obs-websocket's answer about something it doesn't have (any more). */
export const NOT_IN_OBS = 600
