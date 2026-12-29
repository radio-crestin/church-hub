import type { MixParamValue, MixTarget } from '../../types'
import type { PictureSection } from '../types'

/** Blocks the console's controls are drawn for: not Host FX, the broadcast mix or a console-wide setting. */
const DRAWN = new Set<MixTarget['kind']>([
  'channel',
  'auxin',
  'fxreturn',
  'bus',
  'fxsend',
  'matrix',
  'extramain',
  'dca',
  'main',
  'send',
  'fx',
  'headamp',
])
const STRIP_PARAMS = new Set(['level', 'mix/pan', 'on'])

/** The control a parameter is drawn on (the EQ curve for `eq/2/g`, the fader for `level`); null for one with no picture (a name, a routing). */
export function pictureSection(
  target: MixTarget,
  param: string,
  value: MixParamValue,
): PictureSection | null {
  if (!DRAWN.has(target.kind)) return null
  if (/^eq\/\d+\/(type|f|g|q)$/.test(param)) return 'eq'
  if (/^dyn\/(thr|ratio|knee|mode)$/.test(param)) return 'dynamics'
  if (/^gate\/(thr|range|mode)$/.test(param)) return 'gate'
  if (param.startsWith('geq/')) return 'geq'
  if (STRIP_PARAMS.has(param) && target.kind !== 'send') return 'strip'
  return typeof value === 'number' ? 'knob' : null
}
