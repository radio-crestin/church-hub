/** The gates and compressors a WING's strip can hold, by the names Behringer gives them; its own four are said in the app's words. */
const DYNAMICS: Record<string, string> = {
  E88: 'Even 88 Gate',
  '9000G': 'Soul 9000 Gate',
  D241G: 'Draw More 241',
  DS902: 'BDX902 De-Esser',
  DEQ: 'Dynamic EQ',
  DEQ2: 'Dual Dynamic EQ',
  WAVE: 'Wave Designer',
  PSE: 'Source Extractor',
  CMB: 'PSE/LA Combo',
  RIDE: 'Auto Rider',
  WARM: 'Soul Warmth Pre',
  B160: 'BDX 160 Comp',
  B560: 'BDX 560 Easy',
  D241C: 'Draw More Comp',
  ECL33: 'Even Comp/Lim',
  '9000C': 'Soul 9000',
  SBUS: 'Soul G Bus Comp',
  RED3: 'Red3 Compressor',
  '76LA': '76 Limiter Amp',
  LA: 'LA Leveler',
  F670: 'Fair Kid',
  BLISS: 'Eternal Bliss',
  NSTR: 'No-Stressor',
  '2250': 'PIA 2250 Rack',
  L100: 'LTA100 Leveler',
  E88C: 'Even 88 Comp',
  LMT: 'LMT Compressor',
  ONEC: 'One Knob Comp',
}
const EQS: Record<string, string> = {
  SOUL: 'Soul Analogue',
  E88: 'Even 88 Formant',
  E84: 'Even 84',
  F110: 'Fortissimo 110',
  PULSAR: 'Pulsar',
  MACH4: 'Mach EQ4',
  PIA: 'PIA 560 GEQ',
}

/** The name of a model a WING loads (`dyn/mode` "76LA" is "76 Limiter Amp"); undefined for any other choice. */
export function wingModelName(
  param: string,
  value: string,
): string | undefined {
  if (param === 'eq/mode') return EQS[value]
  return param === 'gate/mode' || param === 'dyn/mode'
    ? DYNAMICS[value]
    : undefined
}

/** Whether these values of a parameter (its choices, or what a change went from and to) are models a WING loads, each with controls of its own. */
export const isModelChoice = (param: string, values: readonly unknown[]) =>
  values.some(
    (value) =>
      typeof value === 'string' && wingModelName(param, value) !== undefined,
  )
