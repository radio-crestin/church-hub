import { MixingInputError } from '../../console/mixingErrors'

const KINDS = 'channel|auxin|fxreturn|bus|fxsend|matrix|extramain|dca'

/** The console paths' prefixes (osc_get_scene's strip ids, AI Mixing's strips) → Church Hub's strip kinds. */
const PATH_KINDS: Record<string, string> = {
  ch: 'channel',
  auxin: 'auxin',
  fxrtn: 'fxreturn',
  bus: 'bus',
  fxsend: 'fxsend',
  mtx: 'matrix',
  main: 'extramain',
  dca: 'dca',
}

/**
 * The change log's key for a strip or a kind of strip: Church Hub's own
 * (`channel:3`, `channel`, `bus:1`, `main`) or the console's path as
 * osc_get_scene gives it (`ch/03`, `ch`, `bus/01`, `main/st`, `lr`, X Air's
 * `rtn/aux` and `rtn/2`, a WING's `main/2`).
 */
export function stripFilterKey(strip: string): string {
  const key = strip.trim().toLowerCase()
  if (new RegExp(`^(${KINDS})(:\\d+)?$`).test(key) || key === 'main') {
    return key.replace(/:0*(\d+)$/, ':$1')
  }
  if (['main/st', 'lr', 'main/m', 'main/1'].includes(key)) return 'main'
  if (key === 'rtn/aux') return 'auxin:1'
  const rtn = /^rtn\/(\d+)$/.exec(key)
  if (rtn) return `fxreturn:${Number(rtn[1])}`
  const [prefix, number] = key.split('/')
  const kind = prefix ? PATH_KINDS[prefix] : undefined
  if (kind && number === undefined) return kind
  if (kind && number && /^\d+$/.test(number)) return `${kind}:${Number(number)}`
  throw new MixingInputError(
    `Not a strip: "${strip}". Use channel:3, channel, bus:1, main, or a console path such as ch/03`,
  )
}
