import type { ConsoleKind, StripKind } from '../types'

export interface StripDef {
  id: string
  kind: StripKind
  number: number
}

interface Layout {
  channels: number
  buses: number
  /** A channel's sends: one per bus, then (X Air) one per effect, `mix/07` to `mix/10`. */
  sends: number
  busId: (bus: number) => string
  mainId: string
}

const pad2 = (n: number) => String(n).padStart(2, '0')

const X32: Layout = {
  channels: 32,
  buses: 16,
  sends: 16,
  busId: (bus) => `bus/${pad2(bus)}`,
  mainId: 'main/st',
}

const LAYOUTS: Record<ConsoleKind, Layout> = {
  x32: X32,
  practice: X32,
  xair: {
    channels: 16,
    buses: 6,
    sends: 10,
    busId: (bus) => `bus/${bus}`,
    mainId: 'lr',
  },
}

/** How many channels and buses a console has, and its strips' paths. */
export function consoleLayout(kind: ConsoleKind): Layout {
  return LAYOUTS[kind]
}

export const channelId = (channel: number) => `ch/${pad2(channel)}`

/** Every strip Mixing reads: the input channels, the mix buses and the main mix. */
export function stripDefs(kind: ConsoleKind): StripDef[] {
  const layout = consoleLayout(kind)
  const numbers = (count: number) =>
    Array.from({ length: count }, (_, i) => i + 1)
  return [
    ...numbers(layout.channels).map((n) => ({
      id: channelId(n),
      kind: 'channel' as const,
      number: n,
    })),
    ...numbers(layout.buses).map((n) => ({
      id: layout.busId(n),
      kind: 'bus' as const,
      number: n,
    })),
    { id: layout.mainId, kind: 'main', number: 0 },
  ]
}

/** The OSC addresses of a strip's name, colour, mute switch and fader. */
export function stripAddresses(id: string) {
  return {
    name: `/${id}/config/name`,
    color: `/${id}/config/color`,
    on: `/${id}/mix/on`,
    level: `/${id}/mix/fader`,
  }
}
