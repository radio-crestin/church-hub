import type { MixState, MixStrip, MixValue } from '../types'

function withValue(strip: MixStrip, value: MixValue): MixStrip {
  if (value.param === 'on') return { ...strip, on: value.value }
  if (value.param === 'level') return { ...strip, level: value.value }
  return strip
}

function matches(strip: MixStrip, value: MixValue): boolean {
  const { target } = value
  if (target.kind === 'send' || target.kind === 'console') return false
  if (target.kind === 'main') return strip.kind === 'main'
  return strip.kind === target.kind && strip.number === target.number
}

/** The mix state with a strip's mute or fader already changed, shown before the console answers. */
export function applyToMixState(state: MixState, value: MixValue): MixState {
  const update = (strip: MixStrip) =>
    matches(strip, value) ? withValue(strip, value) : strip
  return {
    channels: state.channels.map(update),
    buses: state.buses.map(update),
    main: update(state.main),
  }
}
