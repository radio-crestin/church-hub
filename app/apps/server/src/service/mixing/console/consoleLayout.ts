import { WING_COUNTS } from '@church-hub/mixer-osc'

import { type MixerFamily, mixerFamily } from '../family/mixerFamily'
import type { ConsoleKind, StripKind, StripTarget } from '../types'

export interface StripDef {
  id: string
  kind: StripKind
  number: number
}

type NumberedKind = Exclude<StripKind, 'main'>

interface Layout {
  /** How many strips of each kind the console has. */
  counts: Record<NumberedKind, number>
  /** The number of a kind's first strip, where it isn't 1 (a WING's Main 2-4). */
  first?: Partial<Record<NumberedKind, number>>
  /** How many buses a channel sends to (X Air: 6 buses, then its 4 FX sends). */
  sends: number
  /** Effects rack slots. */
  fx: number
  /** A strip's path: `ch/01`, `bus/1`, `lr`. */
  stripId: (target: StripTarget) => string
  /** A preamp's path by the console's own number. */
  headampId: (number: number) => string
}

const pad2 = (n: number) => String(n).padStart(2, '0')
const pad3 = (n: number) => String(n).padStart(3, '0')

const X32_PATHS: Record<NumberedKind, (n: number) => string> = {
  channel: (n) => `ch/${pad2(n)}`,
  auxin: (n) => `auxin/${pad2(n)}`,
  fxreturn: (n) => `fxrtn/${pad2(n)}`,
  bus: (n) => `bus/${pad2(n)}`,
  fxsend: (n) => `fxsend/${n}`,
  matrix: (n) => `mtx/${pad2(n)}`,
  extramain: (n) => `main/${n}`,
  dca: (n) => `dca/${n}`,
}

const XAIR_PATHS: Record<NumberedKind, (n: number) => string> = {
  channel: (n) => `ch/${pad2(n)}`,
  auxin: () => 'rtn/aux',
  fxreturn: (n) => `rtn/${n}`,
  bus: (n) => `bus/${n}`,
  fxsend: (n) => `fxsend/${n}`,
  matrix: (n) => `mtx/${pad2(n)}`,
  extramain: (n) => `main/${n}`,
  dca: (n) => `dca/${n}`,
}

const X32: Layout = {
  counts: {
    channel: 32,
    auxin: 8,
    fxreturn: 8,
    bus: 16,
    fxsend: 0,
    matrix: 6,
    extramain: 0,
    dca: 8,
  },
  sends: 16,
  fx: 8,
  stripId: (target) =>
    target.kind === 'main' ? 'main/st' : X32_PATHS[target.kind](target.number),
  headampId: (n) => `headamp/${pad3(n)}`,
}

const XAIR: Layout = {
  counts: {
    channel: 16,
    auxin: 1,
    fxreturn: 4,
    bus: 6,
    fxsend: 4,
    matrix: 0,
    extramain: 0,
    dca: 4,
  },
  sends: 10,
  fx: 4,
  stripId: (target) =>
    target.kind === 'main' ? 'lr' : XAIR_PATHS[target.kind](target.number),
  headampId: (n) => `headamp/${pad2(n)}`,
}

const WING: Layout = {
  counts: {
    channel: WING_COUNTS.channel,
    auxin: WING_COUNTS.auxin,
    fxreturn: 0,
    bus: WING_COUNTS.bus,
    fxsend: 0,
    matrix: WING_COUNTS.matrix,
    extramain: WING_COUNTS.main - 1,
    dca: WING_COUNTS.dca,
  },
  first: { extramain: 2 },
  sends: WING_COUNTS.bus,
  fx: WING_COUNTS.fx,
  stripId: (target) =>
    target.kind === 'main' ? 'main/1' : X32_PATHS[target.kind](target.number),
  headampId: (n) => `headamp/${pad3(n)}`,
}

const LAYOUTS: Record<MixerFamily, Layout> = {
  x32: X32,
  xair: XAIR,
  wing: WING,
}

/** How many strips, sends and effects a console has, and their paths. */
export function consoleLayout(kind: ConsoleKind): Layout {
  return LAYOUTS[mixerFamily(kind)]
}

/** The strip kinds in the order the console lists them. */
const STRIP_ORDER: NumberedKind[] = [
  'channel',
  'auxin',
  'fxreturn',
  'bus',
  'fxsend',
  'matrix',
  'extramain',
  'dca',
]

/** Every strip Mixing reads, in the console's order, the main mix last. */
export function stripDefs(kind: ConsoleKind): StripDef[] {
  const layout = consoleLayout(kind)
  const defs: StripDef[] = STRIP_ORDER.flatMap((stripKind) =>
    Array.from({ length: layout.counts[stripKind] }, (_, i) => {
      const number = (layout.first?.[stripKind] ?? 1) + i
      return {
        id: layout.stripId({ kind: stripKind, number }),
        kind: stripKind,
        number,
      }
    }),
  )
  defs.push({ id: layout.stripId({ kind: 'main' }), kind: 'main', number: 0 })
  return defs
}

/** The parameters every strip shows on the desk: name, colour, mute, fader, pan, DCA and mute groups. */
export function stripAddresses(def: Pick<StripDef, 'id' | 'kind'>) {
  const id = def.id
  if (def.kind === 'dca') {
    return {
      name: `/${id}/config/name`,
      color: `/${id}/config/color`,
      on: `/${id}/on`,
      level: `/${id}/fader`,
    }
  }
  return {
    name: `/${id}/config/name`,
    color: `/${id}/config/color`,
    on: `/${id}/mix/on`,
    level: `/${id}/mix/fader`,
    pan: `/${id}/mix/pan`,
    dcas: `/${id}/grp/dca`,
    muteGroups: `/${id}/grp/mute`,
  }
}
