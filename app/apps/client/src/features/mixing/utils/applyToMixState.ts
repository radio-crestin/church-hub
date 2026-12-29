import type { MixState, MixStrip, MixValue } from '../types'

/** The strip's own field a value changes, if it is one the desk shows. */
function withValue(strip: MixStrip, { param, value }: MixValue): MixStrip {
  if (param === 'on' && typeof value === 'boolean')
    return { ...strip, on: value }
  if (param === 'level' && typeof value === 'number') {
    return { ...strip, level: value }
  }
  if (param === 'mix/pan' && typeof value === 'number') {
    return { ...strip, pan: value }
  }
  if (param === 'name' && typeof value === 'string') {
    return { ...strip, name: value }
  }
  if (param === 'color' && typeof value === 'string') {
    return { ...strip, color: value }
  }
  return strip
}

function matches(strip: MixStrip, { target }: MixValue): boolean {
  if (target.kind === 'main') return strip.kind === 'main'
  if (!('number' in target)) return false
  return strip.kind === target.kind && strip.number === target.number
}

/** The mix state with a strip's mute, fader, pan, name or colour already changed, shown before the console answers. */
export function applyToMixState(state: MixState, value: MixValue): MixState {
  const update = (strip: MixStrip) =>
    matches(strip, value) ? withValue(strip, value) : strip
  return {
    channels: state.channels.map(update),
    returns: state.returns.map(update),
    buses: state.buses.map(update),
    fxSends: state.fxSends.map(update),
    matrices: state.matrices.map(update),
    extraMains: state.extraMains.map(update),
    dcas: state.dcas.map(update),
    main: update(state.main),
  }
}
