import type { MixParamInfo } from '../types'

/** The Detail pane's devices, in signal order. */
export type DeviceKind = 'input' | 'gate' | 'eq' | 'dyn' | 'insert' | 'sends'

export interface Device {
  kind: DeviceKind
  params: MixParamInfo[]
  /** Its on/off switch (`gate/on`); the input and the sends have none. */
  activator: MixParamInfo | null
}

const ORDER: DeviceKind[] = ['input', 'gate', 'eq', 'dyn', 'insert', 'sends']

/** Which device a parameter belongs to; null for what the strip itself shows (fader, mute, name, groups). */
function deviceOf({ target, param }: MixParamInfo): DeviceKind | null {
  if (target.kind === 'headamp') return 'input'
  if (target.kind === 'send') return 'sends'
  const section = param.split('/')[0]
  if (section === 'preamp' || section === 'delay') return 'input'
  if (section === 'gate') return 'gate'
  if (section === 'eq' || section === 'geq') return 'eq'
  if (section === 'dyn') return 'dyn'
  if (section === 'insert') return 'insert'
  // A bus's or the main mix's sends to the matrices.
  if (/^mix\/\d{2}\//.test(param)) return 'sends'
  return null
}

/**
 * A block's parameters as the chain of devices the Detail pane shows, left to
 * right in signal order: input, gate, EQ, compressor, insert, sends. Only the
 * devices this block has: a DCA has none.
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
    const activator =
      own.find(
        (info) => info.param === `${kind}/on` && info.target.kind !== 'send',
      ) ?? null
    return [{ kind, params: own, activator }]
  })
}

/** A device's parameter by name (`gate/thr`), for the block's own target. */
export function findParam(
  params: MixParamInfo[],
  param: string,
): MixParamInfo | undefined {
  return params.find((info) => info.param === param)
}
