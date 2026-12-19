import { type Family, SOURCE_RULES } from './sourceRules'
import type {
  ChannelPlan,
  ConsoleModel,
  FxPlan,
  HostFxSlotPlan,
  InputRole,
} from '../types'

export interface GroupSpec {
  name: string
  color: string
  families: Family[]
  roles?: InputRole[]
  /** The group of every effect return. */
  fx?: boolean
  why: string
}

export const DCA_LAYOUT: Record<ConsoleModel, GroupSpec[]> = {
  x32: [
    {
      name: 'Drums',
      color: 'RD',
      families: ['drums'],
      why: 'the whole kit on one fader',
    },
    {
      name: 'Bass',
      color: 'MG',
      families: ['bass'],
      why: 'the low end against the kick',
    },
    {
      name: 'Guitars',
      color: 'YE',
      families: ['guitars'],
      why: 'solos and rhythm parts',
    },
    { name: 'Keys', color: 'GN', families: ['keys'], why: 'keys and piano' },
    {
      name: 'Lead Vox',
      color: 'CY',
      families: [],
      roles: ['lead-vocal'],
      why: 'the most-ridden fader of the service',
    },
    {
      name: 'BGV',
      color: 'BL',
      families: [],
      roles: ['backing-vocal'],
      why: 'the blend under the lead',
    },
    {
      name: 'FX',
      color: 'BL',
      families: [],
      fx: true,
      why: 'every effect return: dry the room out for the sermon',
    },
    {
      name: 'Playback',
      color: 'WH',
      families: ['playback', 'speech'],
      roles: ['playback', 'speech'],
      why: 'tracks, walk-in music and the spoken parts',
    },
  ],
  xair: [
    {
      name: 'Vocals',
      color: 'CY',
      families: ['vocals'],
      why: 'every voice on one fader: the most-ridden of the service',
    },
    {
      name: 'Drums',
      color: 'RD',
      families: ['drums'],
      why: 'the whole kit on one fader',
    },
    {
      name: 'Band',
      color: 'GN',
      families: ['bass', 'guitars', 'keys', 'other'],
      why: 'bass, guitars and keys: tuck the band under the vocals',
    },
    {
      name: 'FX',
      color: 'BL',
      families: [],
      fx: true,
      why: 'every effect return: dry the room out for the sermon',
    },
  ],
}

export const MUTE_LAYOUT: GroupSpec[] = [
  {
    name: 'FX',
    color: 'BL',
    families: [],
    fx: true,
    why: 'one button kills every reverb and delay between songs and for speaking',
  },
  {
    name: 'Band',
    color: 'WH',
    families: ['drums', 'bass', 'guitars', 'keys', 'vocals', 'other'],
    why: 'between songs and for the sermon: the stage goes quiet while the pulpit and playback stay up',
  },
  {
    name: 'Playback',
    color: 'WH',
    families: ['playback'],
    roles: ['playback'],
    why: 'tracks and walk-in music off when the band starts',
  },
]

/** Whether a channel belongs in a group (a click never does). */
export function inGroup(spec: GroupSpec, c: ChannelPlan): boolean {
  if (c.role === 'click') return false
  if (spec.roles) return spec.roles.includes(c.role)
  return spec.families.includes(SOURCE_RULES[c.role].family)
}

/** The FX group's members: every send effect's return ("FX1 Vox Plate") and the computer's ("Host Vocal Plate"). */
export function fxMembers(fx: FxPlan[], hostFx: HostFxSlotPlan[]): string[] {
  return [
    ...fx.filter((f) => f.use === 'send').map((f) => `FX${f.slot} ${f.name}`),
    ...hostFx.map((h) => `Host ${h.name}`),
  ]
}
