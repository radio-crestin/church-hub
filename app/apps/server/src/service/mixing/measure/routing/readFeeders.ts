import { pad2 } from '../../capture/mixer/pad'
import { OFF_DB } from '../../changes/guard/safetyLimits'
import { consoleLayout } from '../../console/consoleLayout'
import { parameterMeta } from '../../console/consoleParameters'
import { readMixValues } from '../../console/readMixValues'
import type { MixerOutputRef } from '../../rooms/types'
import type { ConsoleKind, MixParamValue } from '../../types'
import { stripLabel } from '../stripLabel'

export interface Feeder {
  prefix: string
  label: string
}

/** The strips that can feed a mix: channels and returns; on an X32 also the buses, into the main. */
function candidates(kind: ConsoleKind, output: MixerOutputRef): string[] {
  const { counts } = consoleLayout(kind)
  const range = (n: number, at: (i: number) => string) =>
    Array.from({ length: n }, (_, i) => at(i + 1))
  const channels = range(counts.channel, (n) => `/ch/${pad2(n)}`)
  if (kind === 'xair') {
    return [
      ...channels,
      '/rtn/aux',
      ...range(counts.fxreturn, (n) => `/rtn/${n}`),
    ]
  }
  const strips = [
    ...channels,
    ...range(counts.auxin, (n) => `/auxin/${pad2(n)}`),
    ...range(counts.fxreturn, (n) => `/fxrtn/${pad2(n)}`),
  ]
  return output.kind.startsWith('main-')
    ? [...strips, ...range(counts.bus, (n) => `/bus/${pad2(n)}`)]
    : strips
}

/** How a strip reaches the mix: a switch to be on, a level to be above -∞. */
interface Route {
  on?: string
  level?: string
}

/** The addresses that route a strip into the mix. */
function routes(
  kind: ConsoleKind,
  strip: string,
  output: MixerOutputRef,
  buses: number[],
): Route[] {
  if (output.kind === 'main-c') return [{ on: `${strip}/mix/mono` }]
  if (output.kind.startsWith('main-')) {
    return [{ on: kind === 'xair' ? `${strip}/mix/lr` : `${strip}/mix/st` }]
  }
  return buses.map((b) => ({
    ...(kind !== 'xair' && { on: `${strip}/mix/${pad2(b)}/on` }),
    level: `${strip}/mix/${pad2(b)}/level`,
  }))
}

async function read(kind: ConsoleKind, addresses: string[]) {
  const known = addresses.filter((a) => parameterMeta(kind, a))
  const values = await readMixValues(
    known.map((a) => ({ target: { kind: 'console' }, param: a })),
  )
  return new Map<string, MixParamValue>(
    known.map((a, i) => [a, values[i] as MixParamValue]),
  )
}

/**
 * The strips that feed the measured mix now: unmuted, fader above -∞, and
 * a send (or the main assign) on and above -∞. They would play into the
 * measurement. `buses`: the bus, or both of a linked pair.
 */
export async function readFeeders(
  kind: ConsoleKind,
  output: MixerOutputRef,
  buses: number[],
  exclude: ReadonlySet<string>,
): Promise<Feeder[]> {
  const strips = candidates(kind, output).filter(
    (s) => !exclude.has(s) && parameterMeta(kind, `${s}/mix/on`),
  )
  const state = await read(
    kind,
    strips.flatMap((s) => [`${s}/mix/on`, `${s}/mix/fader`]),
  )
  const live = strips.filter(
    (s) =>
      state.get(`${s}/mix/on`) === true &&
      Number(state.get(`${s}/mix/fader`)) > OFF_DB,
  )
  const paths = live.map((s) =>
    routes(kind, s, output, buses).filter(
      (r) =>
        (r.on && parameterMeta(kind, r.on)) ||
        (r.level && parameterMeta(kind, r.level)),
    ),
  )
  const sends = await read(
    kind,
    paths
      .flat()
      .flatMap((r) => [r.on, r.level].filter((a): a is string => !!a)),
  )
  return live
    .filter((_, i) =>
      paths[i]?.some(
        (r) =>
          (!r.on || sends.get(r.on) !== false) &&
          (!r.level || Number(sends.get(r.level) ?? OFF_DB) > OFF_DB),
      ),
    )
    .map((prefix) => ({ prefix, label: stripLabel(prefix) }))
}
