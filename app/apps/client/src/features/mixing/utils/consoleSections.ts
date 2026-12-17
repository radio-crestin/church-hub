import type { ConsoleKind } from '../types'

/** A part of the console that is no strip: what it is called and the setting paths it reads. */
export interface ConsoleSection {
  id: string
  /** i18n key under `mixing:inspector.console`, with `number` for an effect. */
  title: string
  number?: number
  prefixes: string[]
}

const range = (count: number) => Array.from({ length: count }, (_, i) => i + 1)

const effects = (count: number): ConsoleSection[] =>
  range(count).map((number) => ({
    id: `fx-${number}`,
    title: 'fx',
    number,
    prefixes: [`fx/${number}`],
  }))

const X32: ConsoleSection[] = [
  { id: 'dca', title: 'dca', prefixes: ['dca'] },
  { id: 'mute-groups', title: 'muteGroups', prefixes: ['config/mute'] },
  ...effects(8),
  { id: 'fx-returns', title: 'fxReturns', prefixes: ['fxrtn'] },
  { id: 'aux-in', title: 'auxIn', prefixes: ['auxin'] },
  { id: 'matrices', title: 'matrices', prefixes: ['mtx'] },
  { id: 'mono', title: 'mono', prefixes: ['main/m', 'config/mono'] },
  { id: 'preamps', title: 'preamps', prefixes: ['headamp'] },
  { id: 'outputs', title: 'outputs', prefixes: ['outputs'] },
  { id: 'routing', title: 'routing', prefixes: ['config/routing'] },
  {
    id: 'links',
    title: 'links',
    prefixes: [
      'config/chlink',
      'config/buslink',
      'config/auxlink',
      'config/fxlink',
      'config/mtxlink',
      'config/linkcfg',
    ],
  },
  {
    id: 'monitor',
    title: 'monitor',
    prefixes: ['config/solo', 'config/talk', 'config/osc'],
  },
]

const XAIR: ConsoleSection[] = [
  { id: 'dca', title: 'dca', prefixes: ['dca'] },
  { id: 'mute-groups', title: 'muteGroups', prefixes: ['config/mute'] },
  ...effects(4),
  { id: 'fx-returns', title: 'fxReturns', prefixes: ['rtn'] },
  { id: 'fx-sends', title: 'fxSends', prefixes: ['fxsend'] },
  { id: 'preamps', title: 'preamps', prefixes: ['headamp'] },
  { id: 'routing', title: 'routing', prefixes: ['routing'] },
  {
    id: 'links',
    title: 'links',
    prefixes: ['config/chlink', 'config/buslink', 'config/linkcfg'],
  },
  {
    id: 'automix',
    title: 'automix',
    prefixes: ['config/amixenable', 'config/amixlock'],
  },
  { id: 'monitor', title: 'monitor', prefixes: ['config/solo'] },
]

/** The console's own parts, beyond its strips, as the inspector lists them (the practice mixer is an X32). */
export function consoleSections(kind: ConsoleKind): ConsoleSection[] {
  return kind === 'xair' ? XAIR : X32
}

/** A console setting's path is in this section. */
export const isInSection = (section: ConsoleSection, param: string) =>
  section.prefixes.some((prefix) => param.startsWith(`${prefix}/`))
