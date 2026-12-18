import { mixLabel } from './mixLabel'
import type { NameOf, OutputOption } from './types'
import type { MixerOutputRef, PhysicalPort } from '../types'

const PORT_WORDS: Record<PhysicalPort['port'], string> = {
  local: 'Out',
  aux: 'Aux out',
  p16: 'P16',
  main: 'Main out',
}

/** A socket with the mix that feeds it, if one does: "Out 9 ← Bus 3 'Monitor L'". */
export function physicalOption(
  port: PhysicalPort,
  mix: MixerOutputRef | null,
  deviceId: string | undefined,
  nameOf?: NameOf,
): OutputOption {
  const feeds = mix ? mixLabel(mix, nameOf) : undefined
  const socket = `${PORT_WORDS[port.port]} ${port.number}`
  return {
    ref: {
      ...(deviceId && { deviceId }),
      ...(mix ?? { kind: 'output', number: port.number }),
      physical: port,
    },
    label: feeds
      ? `${socket} ← ${feeds}`
      : `${socket} (not fed by a main, bus or matrix)`,
    group: 'physical',
    ...(feeds && { feeds }),
  }
}
