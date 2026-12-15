import type { MixParam } from '../types'

/** Where a strip's setting sits in the inspector, in this order. */
export const STRIP_SECTIONS = [
  'level',
  'input',
  'eq',
  'gate',
  'compressor',
  'sends',
  'delay',
  'insert',
  'groups',
  'automix',
  'name',
  'other',
] as const

export type StripSection = (typeof STRIP_SECTIONS)[number]

const BY_ROOT: Record<string, StripSection> = {
  preamp: 'input',
  delay: 'delay',
  eq: 'eq',
  geq: 'eq',
  gate: 'gate',
  dyn: 'compressor',
  insert: 'insert',
  grp: 'groups',
  automix: 'automix',
}

const LEVEL_PATHS = new Set([
  'mix/pan',
  'mix/st',
  'mix/mono',
  'mix/mlevel',
  'mix/lr',
])
const NAME_PATHS = new Set(['config/name', 'config/color', 'config/icon'])

/** The inspector section of a strip's setting: its fader, mute and pan first, then the input, EQ, dynamics, sends. */
export function settingSection({ target, param }: MixParam): StripSection {
  if (target.kind === 'send' || /^mix\/\d+\//.test(param)) return 'sends'
  if (param === 'on' || param === 'level' || LEVEL_PATHS.has(param)) {
    return 'level'
  }
  if (NAME_PATHS.has(param)) return 'name'
  if (param.startsWith('config/')) return 'input'
  return BY_ROOT[param.split('/')[0] ?? ''] ?? 'other'
}
