import type { MixParamInfo } from '../types'

/** The channel panel's devices, in signal order, its setup last. */
export type DeviceKind =
  | 'setup'
  | 'input'
  | 'gate'
  | 'eq'
  | 'dyn'
  | 'insert'
  | 'sends'

export interface Device {
  kind: DeviceKind
  params: MixParamInfo[]
  /** Its on/off switch (`gate/on`); the input and the sends have none. */
  activator: MixParamInfo | null
}

const ORDER: DeviceKind[] = [
  'input',
  'gate',
  'eq',
  'dyn',
  'insert',
  'sends',
  'setup',
]

/** What the strip is and where it goes: its name, colour, source, USB return, main and group assignments. */
const SETUP_PARAMS = new Set([
  'name',
  'color',
  'preamp/rtnsw',
  'preamp/rtntrim',
  'mix/lr',
  'mix/width',
  'mix/st',
  'mix/mono',
  'mix/mlevel',
])
const SETUP_SECTIONS = new Set(['config', 'grp', 'automix'])

/** Which device a parameter belongs to; null for what the strip itself shows (fader, mute, pan). */
function deviceOf({ target, param }: MixParamInfo): DeviceKind | null {
  if (target.kind === 'headamp') return 'input'
  if (target.kind === 'send') return 'sends'
  const section = param.split('/')[0] ?? ''
  if (SETUP_PARAMS.has(param) || SETUP_SECTIONS.has(section)) return 'setup'
  // `tool`: a WING's tone filter, beside its low and high cut.
  if (section === 'preamp' || section === 'delay' || section === 'tool')
    return 'input'
  if (section === 'gate') return 'gate'
  if (section === 'eq' || section === 'geq') return 'eq'
  if (section === 'dyn') return 'dyn'
  if (section === 'insert') return 'insert'
  // A strip's sends to buses, matrices (`mx1`) and mains (`m2`), and the EQ a WING puts before them.
  if (/^mix\/(?:\d{2}|mx?\d)\//.test(param) || section === 'peq') return 'sends'
  return null
}

/**
 * A block's parameters as the chain of devices its panel shows, left to right
 * in signal order: input, gate, EQ, compressor, insert, sends, then its setup.
 * Only the devices this block has: a DCA has only its setup.
 */
export function deviceChain(params: MixParamInfo[]): Device[] {
  const byKind = new Map<DeviceKind, MixParamInfo[]>()
  for (const info of params) {
    const kind = deviceOf(info)
    if (!kind) continue
    byKind.set(kind, [...(byKind.get(kind) ?? []), info])
  }
  return ORDER.flatMap((kind) => {
    const own = byKind.get(kind)
    if (!own) return []
    // A WING's two inserts, before and after the fader, have a switch each in the panel: neither is the whole device's.
    const isTwo = findParam(own, 'insert/post/on') !== undefined
    const activator = isTwo
      ? null
      : (own.find(
          (info) => info.param === `${kind}/on` && info.target.kind !== 'send',
        ) ?? null)
    return [{ kind, params: own, activator }]
  })
}

/** The controls of the model a gate, an EQ or a compressor holds, where the mixer swaps them (`dyn/par/01`); none for its usual one. */
export const modelParams = (params: MixParamInfo[]): MixParamInfo[] =>
  params.filter((info) => /^(?:gate|eq|dyn)\/par\/\d+$/.test(info.param))

/** A device's parameter by name (`gate/thr`), for the block's own target. */
export function findParam(
  params: MixParamInfo[],
  param: string,
): MixParamInfo | undefined {
  return params.find((info) => info.param === param)
}
