import type { TFunction } from 'i18next'

/** What the audio process says (in English) that the app knows, by its words: the key under `hostFx.engineSays`, its params from the named groups. */
const KNOWN: [RegExp, string][] = [
  [/^No audio device is chosen for Host FX$/, 'noDeviceChosen'],
  [/^No audio device (?<device>.+)$/, 'noDevice'],
  [/^The audio device stopped \(.*\); waiting for it$/, 'deviceStopped'],
  [
    /^Uses USB (?<usb>\d+) but the device has (?<ins>\d+) in \/ (?<outs>\d+) out$/,
    'tooFewChannels',
  ],
  [/ASIO driver may be in use by another program/, 'asioBusy'],
  [/^The ping didn't come back/, 'pingLost'],
  [/^A measurement is already running$/, 'measuring'],
  [/^The slot needs a USB input and output to measure$/, 'pingNoUsb'],
  [
    /^The device has (?<ins>\d+) USB inputs and (?<outs>\d+) outputs$/,
    'pingTooFew',
  ],
  [/^The measurement didn't finish/, 'pingStalled'],
  [/^The plugin is still loading$/, 'pluginLoading'],
  [/^The plugin crashed/, 'pluginCrashed'],
  [/^The plugin didn't load/, 'pluginFailed'],
  [
    /isn't running: a plug-in's settings are read while it plays/,
    'pluginNotRunning',
  ],
  [/^The plugin host stopped$/, 'pluginHostStopped'],
  [
    /^The plug-in stopped responding \(no answer for (?<seconds>\d+) s\)$/,
    'pluginHung',
  ],
  [
    /^The plug-in's audio stopped \(no block finished for (?<seconds>\d+) s\)$/,
    'pluginAudioStalled',
  ],
  [/^The plug-in's output went NaN or infinite$/, 'pluginBrokeSound'],
  [/^No answer within \d+ ms$/, 'noAnswer'],
]

/**
 * A message of the audio engine (its state, a slot it can't run, a ping that
 * failed) in the person's language; one the app doesn't know yet is shown
 * as the engine said it.
 */
export function engineText(message: string, t: TFunction): string {
  for (const [pattern, key] of KNOWN) {
    const match = pattern.exec(message)
    if (match) return t(`hostFx.engineSays.${key}`, { ...match.groups })
  }
  return message
}
