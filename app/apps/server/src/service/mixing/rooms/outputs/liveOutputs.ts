import { mixLabel } from './mixLabel'
import { outputCatalogue } from './outputCatalogue'
import { physicalOption } from './physicalOption'
import type { OutputFamily, OutputOption } from './types'
import { wingSourceMix } from './wingSourceMix'
import { x32SourceMix } from './x32SourceMix'
import { xairAuxOuts } from './xairAuxOuts'
import { xairMainOutMix } from './xairMainOutMix'
import { xairSourceMix } from './xairSourceMix'
import { readMixValues } from '../../console/readMixValues'
import type { MixParamValue } from '../../types'
import type { MixerOutputRef, PhysicalPort } from '../types'

const pad2 = (n: number) => String(n).padStart(2, '0')
const range = (count: number) => Array.from({ length: count }, (_, i) => i + 1)

interface Socket {
  port: PhysicalPort
  /** Where the console says what feeds it: one address, or a WING's group and number. */
  addresses: string[]
  mixOf: (values: MixParamValue[]) => MixerOutputRef | null
}

function sockets(family: OutputFamily, model: string | undefined): Socket[] {
  if (family === 'x32') {
    return (['local', 'aux', 'p16'] as const).flatMap((port) =>
      range(port === 'aux' ? 6 : 16).map((n) => ({
        port: { port, number: n },
        addresses: [
          `/outputs/${port === 'local' ? 'main' : port}/${pad2(n)}/src`,
        ],
        mixOf: ([source]) => x32SourceMix(Number(source)),
      })),
    )
  }
  if (family === 'wing') {
    return (['local', 'aux'] as const).flatMap((port) =>
      range(8).map((n) => ({
        port: { port, number: n },
        addresses: ['grp', 'in'].map(
          (field) => `/routing/${port}/${pad2(n)}/${field}`,
        ),
        mixOf: ([group, input]) => wingSourceMix(String(group), Number(input)),
      })),
    )
  }
  return [
    ...range(2).map((n) => ({
      port: { port: 'main' as const, number: n },
      addresses: ['/routing/main/01'],
      mixOf: ([source]: MixParamValue[]) => xairMainOutMix(Number(source), n),
    })),
    ...range(xairAuxOuts(model)).map((n) => ({
      port: { port: 'aux' as const, number: n },
      addresses: [`/routing/aux/${pad2(n)}`],
      mixOf: ([source]: MixParamValue[]) => xairSourceMix(Number(source)),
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
    ...range(family === 'wing' ? 8 : 6).map((n): [string, string] => [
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
      ...ports.flatMap((s) => s.addresses),
    ].map((param) => ({ target: { kind: 'console' }, param })),
  )
  const fed = values.slice(names.length)
  const nameByKey = new Map(
    names.map(([key], i) => [key, String(values[i] ?? '')] as const),
  )
  const nameOf = (kind: 'bus' | 'matrix', n: number) =>
    nameByKey.get(`${kind}:${n}`) || undefined
  const mixes = outputCatalogue(family, model, deviceId)
    .filter((option) => option.group !== 'physical')
    .map((option) => ({ ...option, label: mixLabel(option.ref, nameOf) }))
  const physical = ports.map((socket) =>
    physicalOption(
      socket.port,
      socket.mixOf(
        fed.splice(0, socket.addresses.length).map((value) => value ?? ''),
      ),
      deviceId,
      nameOf,
    ),
  )
  return [...mixes, ...physical]
}
