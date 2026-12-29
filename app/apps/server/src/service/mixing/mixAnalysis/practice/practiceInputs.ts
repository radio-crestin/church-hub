import { CARD_ROUTING_BLOCKS, pad2 } from '@church-hub/mixer-osc'

import { practiceSolo, soloAddresses } from './practiceSolo'
import { strengthOf } from './strengthOf'
import { X32_OUTPUT_SETS } from '../../hostfx/plan/x32OutputSets'
import { blockChannels } from '../../routing/blockChannels'
import type { RoutingSnapshot } from '../../routing/types'
import { xairPatchOf } from '../../routing/xairPatchOf'
import { xairSendOf } from '../../routing/xairSendOf'

type Values = Record<string, unknown>

/** How loud each of the band's 32 parts is in one sound, by the part's number (0-based). */
export type Parts = Record<number, number>

const range = (count: number) => Array.from({ length: count }, (_, i) => i + 1)

/** What the practice card needs beside the routing to play what each mix sends: every channel's sends and switches. */
export function practiceAddresses(kind: RoutingSnapshot['kind']): string[] {
  if (kind === 'xair') {
    return [
      ...soloAddresses(kind),
      ...range(16).flatMap((n) => {
        const ch = `/ch/${pad2(n)}/mix`
        return [
          ...['on', 'fader', 'lr', 'pan'].map((leaf) => `${ch}/${leaf}`),
          ...range(6).map((bus) => `${ch}/${pad2(bus)}/level`),
        ]
      }),
      ...['/lr', ...range(6).map((n) => `/bus/${n}`)].flatMap((strip) => [
        `${strip}/mix/on`,
        `${strip}/mix/fader`,
      ]),
    ]
  }
  return [
    ...soloAddresses(kind),
    ...range(32).flatMap((n) => {
      const ch = `/ch/${pad2(n)}/mix`
      return [
        ...['on', 'fader', 'st', 'pan'].map((leaf) => `${ch}/${leaf}`),
        ...range(16).flatMap((bus) => [
          `${ch}/${pad2(bus)}/on`,
          `${ch}/${pad2(bus)}/level`,
        ]),
      ]
    }),
    ...['/main/st', ...range(16).map((n) => `/bus/${pad2(n)}`)].flatMap(
      (strip) => [`${strip}/mix/on`, `${strip}/mix/fader`],
    ),
  ]
}

/**
 * What each of the practice card's inputs carries, by the console's own routing and mix: a socket its part of the
 * band, a channel its part at its tap, a bus or the main the parts sent to it. So what a listen hears on the practice
 * mixer is what it would hear on a real one. An input left out carries nothing. `loop`: the inputs the phones are
 * cabled into, which carry the solo bus.
 */
export function practiceInputs(
  snapshot: RoutingSnapshot,
  values: Values,
  loop: number[],
): Parts[] {
  const mix = mixer(snapshot.kind, values)
  const solo = practiceSolo(snapshot.kind, values, mix)
  /** Input n's own sound: its part of the band, or what the phones' cable brings it. */
  const socket = (n: number): Parts =>
    loop.includes(n) ? solo(loop.indexOf(n) ? 'R' : 'L') : { [n - 1]: 1 }
  if (snapshot.kind === 'xair') {
    const patch = xairPatchOf(snapshot)
    return range(18).map((usb) => {
      const carries = xairSendOf(snapshot, usb, patch)
      switch (carries.kind) {
        case 'socket':
          return socket(carries.input)
        case 'channel':
          return mix.channel(
            carries.channel,
            patch.get(carries.channel) ?? -1,
            carries.tap.startsWith('POST') && carries.tap !== 'POSTEQ',
          )
        case 'mix':
          return carries.src >= 36
            ? mix.main(carries.src === 36 ? 'L' : 'R')
            : carries.src >= 26 && carries.src <= 31
              ? mix.bus(carries.src - 25)
              : {}
        default:
          return {}
      }
    })
  }
  return CARD_ROUTING_BLOCKS.flatMap((block) => {
    const source = String(snapshot.values[`/config/routing/CARD/${block}`])
    const inputs = /^AN(\d+)-/.exec(source)
    const set = X32_OUTPUT_SETS.find((s) => s.source === source)
    return blockChannels(block).map((_, i): Parts => {
      if (inputs) return socket(Number(inputs[1]) + i)
      if (!set) return {}
      if (i >= set.count) return solo(i === set.count ? 'L' : 'R')
      const output = `/outputs/${set.port}/${pad2(set.first + i)}`
      const src = Number(snapshot.values[`${output}/src`] ?? 0)
      if (src === 1 || src === 2) return mix.main(src === 1 ? 'L' : 'R')
      if (src >= 4 && src <= 19) return mix.bus(src - 3)
      if (src >= 26 && src <= 57)
        return mix.channel(
          src - 25,
          src - 26,
          String(snapshot.values[`${output}/pos`]).startsWith('POST'),
        )
      return {}
    })
  })
}

/** What a mix of the practice console carries, by its strips. */
export type PracticeMix = ReturnType<typeof mixer>

/** The console's sums: each channel's part, scaled by its switches, fader, sends and pan. */
function mixer(kind: RoutingSnapshot['kind'], values: Values) {
  const x32 = kind === 'x32'
  const patch = (n: number) => n - 1
  const on = (address: string) => strengthOf.on(values[address])
  const level = (address: string) => strengthOf.db(values[address])
  const strip = (path: string) =>
    on(`${path}/mix/on`) * level(`${path}/mix/fader`)
  const channel = (n: number) => `/ch/${pad2(n)}`
  const sum = (of: (n: number) => number): Parts =>
    Object.fromEntries(
      range(x32 ? 32 : 16)
        .map((n) => [patch(n), of(n)] as const)
        .filter(([, gain]) => gain > 0),
    )
  return {
    channel: (n: number, part: number, afterFader: boolean): Parts =>
      part < 0 ? {} : { [part]: afterFader ? strip(channel(n)) : 1 },
    bus: (bus: number) =>
      sum((n) => {
        const send = `${channel(n)}/mix/${pad2(bus)}`
        return (
          on(`${channel(n)}/mix/on`) *
          (x32 ? on(`${send}/on`) : 1) *
          level(`${send}/level`) *
          strip(`/bus/${x32 ? pad2(bus) : bus}`)
        )
      }),
    main: (side: 'L' | 'R') =>
      sum((n) => {
        const pan = Number(values[`${channel(n)}/mix/pan`]) || 0
        const toward = (side === 'L' ? -pan : pan) / 100
        return (
          on(`${channel(n)}/mix/${x32 ? 'st' : 'lr'}`) *
          strip(channel(n)) *
          Math.min(1, 1 + toward) *
          strip(x32 ? '/main/st' : '/lr')
        )
      }),
  }
}
