/** Words that name a Behringer/Midas mixer's USB interface on their own. */
const MODEL_WORDS = new Set([
  'XR18',
  'XR16',
  'XR12',
  'X18',
  'X16',
  'X12',
  'X32',
  'M32',
  'DN32',
  'DL32',
  'WING',
  'XAIR',
  'XUSB',
  'XLIVE',
])
/** Words that do after a lone "X": "X-AIR", "X AIR", "X-USB", "X-LIVE". */
const AFTER_X = new Set(['AIR', 'USB', 'LIVE'])
/** Words in an input's own name or device id that say it carries the mixer. */
const MIXER_HINT = /behringer|midas|mixer/i

/**
 * True when an OBS input's name or sound device is the mixer's USB audio, as
 * drivers name it: "X18/XR18", "X-USB", "IN 1-8 (BEHRINGER X-AIR)", "X-AIR
 * ASIO Driver", "DN32-USB", "WING". Whole words only: "Swing" is not a Wing.
 */
export function looksLikeMixer(name: string): boolean {
  const words = name.toUpperCase().match(/[A-Z0-9]+/g) ?? []
  return (
    MIXER_HINT.test(name) ||
    words.some(
      (word, i) =>
        MODEL_WORDS.has(word) ||
        (word === 'X' && AFTER_X.has(words[i + 1] ?? '')),
    )
  )
}
