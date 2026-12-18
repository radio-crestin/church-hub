import { mixLabel } from './mixLabel'
import { outputCatalogue } from './outputCatalogue'
import { physicalOption } from './physicalOption'
import type { OutputFamily, OutputOption } from './types'
import { x32SourceMix } from './x32SourceMix'
import { xairAuxOuts } from './xairAuxOuts'
import { xairMainOutMix } from './xairMainOutMix'
import { xairSourceMix } from './xairSourceMix'
import { readMixValues } from '../../console/readMixValues'
import type { MixerOutputRef, PhysicalPort } from '../types'

const pad2 = (n: number) => String(n).padStart(2, '0')
const range = (count: number) => Array.from({ length: count }, (_, i) => i + 1)

interface Socket {
  port: PhysicalPort
  address: string
  mixOf: (source: number) => MixerOutputRef | null
}

function sockets(family: OutputFamily, model: string | undefined): Socket[] {
  if (family === 'x32') {
    return (['local', 'aux', 'p16'] as const).flatMap((port) =>
      range(port === 'aux' ? 6 : 16).map((n) => ({
        port: { port, number: n },
        address: `/outputs/${port === 'local' ? 'main' : port}/${pad2(n)}/src`,
        mixOf: x32SourceMix,
      })),
    )
  }
  return [
    ...range(2).map((n) => ({
      port: { port: 'main' as const, number: n },
      address: '/routing/main/01',
      mixOf: (source: number) => xairMainOutMix(source, n),
    })),
    ...range(xairAuxOuts(model)).map((n) => ({
      port: { port: 'aux' as const, number: n },
      address: `/routing/aux/${pad2(n)}`,
      mixOf: xairSourceMix,
    })),
  ]
}

function nameAddresses(family: OutputFamily): [string, string][] {
  if (family === 'xair') {
    return range(6).map((n) => [`bus:${n}`, `/bus/${n}/config/name`])
  }
  return [
    ...range(16).map((n): [string, string] => [
      `bus:${n}`,
      `/bus/${pad2(n)}/config/name`,
    ]),
    ...range(6).map((n): [string, string] => [
      `matrix:${n}`,
      `/mtx/${pad2(n)}/config/name`,
    ]),
  ]
}

/** The connected console's mixes with their names, and its sockets with the mix its routing feeds each. */
export async function liveOutputs(
  family: OutputFamily,
  model: string | undefined,
  deviceId: string | undefined,
): Promise<OutputOption[]> {
  const names = nameAddresses(family)
  const ports = sockets(family, model)
  const values = await readMixValues(
    [
      ...names.map(([, address]) => address),
      ...ports.map((s) => s.address),
    ].map((param) => ({ target: { kind: 'console' }, param })),
  )
  const nameByKey = new Map(
    names.map(([key], i) => [key, String(values[i] ?? '')] as const),
  )
  const nameOf = (kind: 'bus' | 'matrix', n: number) =>
    nameByKey.get(`${kind}:${n}`) || undefined
  const mixes = outputCatalogue(family, model, deviceId)
    .filter((option) => option.group !== 'physical')
    .map((option) => ({ ...option, label: mixLabel(option.ref, nameOf) }))
  const physical = ports.map((socket, i) =>
    physicalOption(
      socket.port,
      socket.mixOf(Number(values[names.length + i])),
      deviceId,
      nameOf,
    ),
  )
  return [...mixes, ...physical]
}
