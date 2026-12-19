// Names as drivers report them: macOS "X18/XR18", "X-USB"; Windows "IN 1-8 (BEHRINGER X-AIR)", "X-AIR ASIO Driver",
// "IN 1-32 (BEHRINGER X-USB)"; the M32's "DN32-USB", "DL32", "X-LIVE", "WING".

/** Words that name a console's USB interface on their own. */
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

/** True when a sound card's name is a Behringer/Midas console's USB interface. Whole words only: "Swing" is not a Wing. */
export function isMixerAudioDevice(name: string): boolean {
  const words = name.toUpperCase().match(/[A-Z0-9]+/g) ?? []
  return words.some(
    (word, i) =>
      MODEL_WORDS.has(word) ||
      (word === 'X' && AFTER_X.has(words[i + 1] ?? '')),
  )
}
