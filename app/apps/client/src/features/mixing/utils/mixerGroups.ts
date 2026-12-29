import type { MixState, MixStrip } from '../types'

/** A run of strips the Mixer view shows together, and folds as one. */
export interface StripGroupDef {
  key:
    | 'channels'
    | 'auxins'
    | 'fxreturns'
    | 'buses'
    | 'fxsends'
    | 'matrices'
    | 'extramains'
    | 'dcas'
  strips: MixStrip[]
}

/** The desk in console order: inputs, then returns, buses, sends, matrices, extra mains and DCAs; groups the console lacks are left out. */
export function mixerGroups(mix: MixState): StripGroupDef[] {
  const groups: StripGroupDef[] = [
    { key: 'channels', strips: mix.channels },
    { key: 'auxins', strips: mix.returns.filter((s) => s.kind === 'auxin') },
    {
      key: 'fxreturns',
      strips: mix.returns.filter((s) => s.kind === 'fxreturn'),
    },
    { key: 'buses', strips: mix.buses },
    { key: 'fxsends', strips: mix.fxSends },
    { key: 'matrices', strips: mix.matrices },
    { key: 'extramains', strips: mix.extraMains },
    { key: 'dcas', strips: mix.dcas },
  ]
  return groups.filter((group) => group.strips.length > 0)
}
