import type { TFunction } from 'i18next'

/** The scene's strip prefixes, by the app's strip names (`mixing:strip.<kind>`). */
const KIND: Record<string, string> = {
  ch: 'channel',
  bus: 'bus',
  auxin: 'auxin',
  fxrtn: 'fxreturn',
  rtn: 'fxreturn',
  mtx: 'matrix',
  dca: 'dca',
  fx: 'fx',
  fxsend: 'fxsend',
  headamp: 'headamp',
}

/** Only these strips have names of their own, not "<kind> <n>". */
const WHOLE: Record<string, string> = {
  lr: 'mixing:strip.main',
  'main/st': 'mixing:strip.main',
  'main/m': 'mixing:consoleSetup.scene.mainMono',
  'rtn/aux': 'mixing:consoleSetup.scene.auxReturn',
  config: 'mixing:strip.console',
  outputs: 'mixing:consoleSetup.scene.routing',
  routing: 'mixing:consoleSetup.scene.routing',
}

/** A scene strip (`ch/01`, `bus/03`, `headamp/000`) as the app names it: "Ch 1", "Bus 3", "Input 1"; `fallback` for one it doesn't know. */
export function stripText(strip: string, fallback: string, t: TFunction) {
  const whole = WHOLE[strip]
  if (whole) return t(whole)
  const [top = '', index = ''] = strip.split('/')
  const kind = KIND[top]
  const n = Number(index)
  if (!kind || Number.isNaN(n)) return fallback
  // X32 head amps count from 000; X Air's from 01.
  const number = top === 'headamp' && index.length === 3 ? n + 1 : n
  return t(`mixing:strip.${kind}`, { number })
}
