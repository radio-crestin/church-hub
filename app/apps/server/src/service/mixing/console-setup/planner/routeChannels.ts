import { type Draft, inputOf } from './draft'
import { HOST_KIT_SENDS } from './hostFxSpecs'
import { SOURCE_RULES } from './sourceRules'
import type {
  BusPlan,
  ChannelPlan,
  FxPlan,
  FxUse,
  HostFxSlotPlan,
  InputRole,
  Send,
} from '../types'

const clampPan = (pan: number) =>
  Math.max(-60, Math.min(60, Math.round(pan / 2) * 2))

/** Audience view: rack toms and hi-hat on the right, the floor tom on the left (a right-handed drummer faces you). */
function defaultPan(role: InputRole, index: number, count: number): number {
  if (role === 'tom')
    return count <= 1
      ? 0
      : Math.round((40 - (80 * index) / (count - 1)) / 2) * 2
  if (count <= 1) return SOURCE_RULES[role].pan
  if (
    role === 'backing-vocal' ||
    role === 'electric-guitar' ||
    role === 'acoustic-guitar' ||
    role === 'keys'
  ) {
    const spread = role === 'backing-vocal' ? 30 : 40
    return (index % 2 === 0 ? -1 : 1) * (spread + 10 * Math.floor(index / 2))
  }
  return SOURCE_RULES[role].pan
}

function panChannels(draft: Draft, channels: ChannelPlan[]): void {
  const side = (c: ChannelPlan) => inputOf(draft, c).side
  for (const c of channels) {
    const source = inputOf(draft, c)
    if (source.side) {
      c.pan = source.side === 'L' ? -100 : 100
      c.why.push('stereo pair: panned hard left/right')
      continue
    }
    if (source.stagePan !== undefined) {
      c.pan = clampPan(source.stagePan)
      c.why.push(
        `panned where it stands on stage (audience view)${Math.abs(source.stagePan) > 60 ? ', no further than ±60 so both sides of the room hear it' : ''}`,
      )
      continue
    }
    const peers = channels.filter((p) => p.role === c.role && !side(p))
    c.pan = defaultPan(c.role, peers.indexOf(c), peers.length)
  }
}

/** Wedges start with the performer's own input and the lead vocal; in-ears get the whole band low, as a bed. */
function monitorSend(c: ChannelPlan, bus: BusPlan): Send[] {
  const own =
    c.performer !== undefined &&
    (c.performer === bus.performer || Boolean(bus.hears?.includes(c.performer)))
  const iem = bus.monitor === 'iem'
  let level: number | undefined
  if (c.role === 'click') level = iem ? -10 : undefined
  else if (own) level = -5
  else if (c.role === 'lead-vocal') level = iem ? -8 : -10
  else if (iem)
    level =
      c.role === 'playback'
        ? -15
        : c.role === 'drum-room' || c.role === 'overhead'
          ? -25
          : -20
  return level === undefined ? [] : [{ to: bus.bus, levelDb: level }]
}

/** The source's FX sends; with the drum room on the computer the whole kit sends to it. A send slot Host FX took over still takes them. */
function fxSends(
  c: ChannelPlan,
  fx: FxPlan[],
  hostFx: HostFxSlotPlan[],
): Send[] {
  const kitLevel = HOST_KIT_SENDS[c.role]
  const kit =
    kitLevel !== undefined && hostFx.some((h) => h.feeds === 'drum-room')
      ? { 'drum-room': kitLevel }
      : {}
  return (
    Object.entries({ ...kit, ...SOURCE_RULES[c.role].fx }) as Array<
      [FxUse, number]
    >
  ).flatMap(([use, levelDb]) => {
    const slot = fx.find(
      (f) => (f.use === 'send' || f.use === 'spare') && f.feeds === use,
    )
    return slot ? [{ to: slot.slot, levelDb }] : []
  })
}

/** Pans, then each channel's monitor and FX sends; a subgrouped channel leaves the main mix. */
export function routeChannels(
  draft: Draft,
  channels: ChannelPlan[],
  buses: BusPlan[],
  fx: FxPlan[],
  hostFx: HostFxSlotPlan[],
): void {
  panChannels(draft, channels)
  for (const c of channels) {
    if (c.leaveRouting) continue
    if (c.subgroup !== undefined) c.toMain = false
    // A mix kept as it is gets no planned levels: the plan never writes them.
    c.monitorSends = buses
      .filter((b) => b.kind === 'monitor' && !b.keepSends)
      .flatMap((b) => monitorSend(c, b))
    c.fxSends = fxSends(c, fx, hostFx)
  }
}
