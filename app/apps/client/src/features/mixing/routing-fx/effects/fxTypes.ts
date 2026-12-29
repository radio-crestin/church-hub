import { WING_FX_TYPES } from './wingFxTypes'

/** The effect families the type list is grouped by, in its order; each is named `mixing:routingFx.effects.groups.<group>`. */
export const FX_GROUPS = [
  'reverb',
  'delay',
  'modulation',
  'combined',
  'eq',
  'dynamics',
  'character',
  'other',
] as const

export type FxGroup = (typeof FX_GROUPS)[number]

export interface FxType {
  name: string
  group: FxGroup
}

/**
 * Each effect's name, in English as the console's own names are (the
 * driver's FX_TYPE_VALUES list), and its family.
 */
const FX_TYPES: Record<string, FxType> = {
  HALL: { name: 'Hall Reverb', group: 'reverb' },
  AMBI: { name: 'Ambience Reverb', group: 'reverb' },
  RPLT: { name: 'Rich Plate Reverb', group: 'reverb' },
  ROOM: { name: 'Room Reverb', group: 'reverb' },
  CHAM: { name: 'Chamber Reverb', group: 'reverb' },
  PLAT: { name: 'Plate Reverb', group: 'reverb' },
  VREV: { name: 'Vintage Reverb', group: 'reverb' },
  VRM: { name: 'Vintage Room', group: 'reverb' },
  GATE: { name: 'Gated Reverb', group: 'reverb' },
  RVRS: { name: 'Reverse Reverb', group: 'reverb' },
  DLY: { name: 'Stereo Delay', group: 'delay' },
  '3TAP': { name: '3-Tap Delay', group: 'delay' },
  '4TAP': { name: '4-Tap Delay', group: 'delay' },
  MODD: { name: 'Modulation Delay', group: 'delay' },
  CRS: { name: 'Chorus', group: 'modulation' },
  FLNG: { name: 'Flanger', group: 'modulation' },
  PHAS: { name: 'Phaser', group: 'modulation' },
  DIMC: { name: 'Dimensional Chorus', group: 'modulation' },
  FILT: { name: 'Stereo Filter', group: 'modulation' },
  ROTA: { name: 'Rotary Speaker', group: 'modulation' },
  PAN: { name: 'Tremolo/Panner', group: 'modulation' },
  SUB: { name: 'Suboctaver', group: 'modulation' },
  PIT: { name: 'Stereo Pitch Shifter', group: 'modulation' },
  PIT2: { name: 'Dual Pitch Shifter', group: 'modulation' },
  'D/RV': { name: 'Delay + Reverb', group: 'combined' },
  'CR/R': { name: 'Chorus + Reverb', group: 'combined' },
  'FL/R': { name: 'Flanger + Reverb', group: 'combined' },
  'D/CR': { name: 'Delay + Chorus', group: 'combined' },
  'D/FL': { name: 'Delay + Flanger', group: 'combined' },
  GEQ: { name: 'Stereo Graphic EQ', group: 'eq' },
  GEQ2: { name: 'Dual Graphic EQ', group: 'eq' },
  TEQ: { name: 'True Stereo Graphic EQ', group: 'eq' },
  TEQ2: { name: 'True Dual Graphic EQ', group: 'eq' },
  P1A: { name: 'Stereo Pultec EQ', group: 'eq' },
  P1A2: { name: 'Dual Pultec EQ', group: 'eq' },
  PQ5: { name: 'Stereo Midrange EQ', group: 'eq' },
  PQ5S: { name: 'Dual Midrange EQ', group: 'eq' },
  DES: { name: 'Stereo De-Esser', group: 'dynamics' },
  DES2: { name: 'Dual De-Esser', group: 'dynamics' },
  WAVD: { name: 'Wave Designer', group: 'dynamics' },
  LIM: { name: 'Stereo Precision Limiter', group: 'dynamics' },
  CMB: { name: 'Stereo Combinator', group: 'dynamics' },
  CMB2: { name: 'Dual Combinator', group: 'dynamics' },
  FAC: { name: 'Stereo Fair Compressor', group: 'dynamics' },
  FAC1M: { name: 'M/S Fair Compressor', group: 'dynamics' },
  FAC2: { name: 'Dual Fair Compressor', group: 'dynamics' },
  LEC: { name: 'Stereo Leisure Compressor', group: 'dynamics' },
  LEC2: { name: 'Dual Leisure Compressor', group: 'dynamics' },
  ULC: { name: 'Stereo UltiComp', group: 'dynamics' },
  ULC2: { name: 'Dual UltiComp', group: 'dynamics' },
  ENH: { name: 'Stereo Enhancer', group: 'character' },
  ENH2: { name: 'Dual Enhancer', group: 'character' },
  EXC: { name: 'Stereo Exciter', group: 'character' },
  EXC2: { name: 'Dual Exciter', group: 'character' },
  IMG: { name: 'Stereo Imager', group: 'character' },
  EDI: { name: 'Edison EX1', group: 'character' },
  SON: { name: 'Sound Maxer', group: 'character' },
  AMP: { name: 'Stereo Guitar Amp', group: 'character' },
  AMP2: { name: 'Dual Guitar Amp', group: 'character' },
  DRV: { name: 'Stereo Tube Stage', group: 'character' },
  DRV2: { name: 'Dual Tube Stage', group: 'character' },
  ...WING_FX_TYPES,
}

/** The graphic EQs: their bands are faders, not knobs. */
export const GRAPHIC_EQ_TYPES = new Set(['GEQ', 'GEQ2', 'TEQ', 'TEQ2'])

/** An empty slot (a WING's). */
export const NO_EFFECT = 'NONE'

/** An effect's name ("Hall Reverb"); its code when it has none here. */
export function fxTypeName(code: string): string {
  return FX_TYPES[code]?.name ?? code
}

/** The console's effect codes by family, in FX_GROUPS' order, each family only when it has one. */
export function fxTypeGroups(
  codes: readonly string[],
): { group: FxGroup; codes: string[] }[] {
  return FX_GROUPS.flatMap((group) => {
    const own = codes.filter(
      (code) => (FX_TYPES[code]?.group ?? 'other') === group,
    )
    return own.length ? [{ group, codes: own }] : []
  })
}
