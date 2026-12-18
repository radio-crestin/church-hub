import {
  AudioWaveform,
  Cable,
  Camera,
  Gauge,
  type LucideIcon,
  Settings2,
} from 'lucide-react'
import type { ComponentType } from 'react'

import { EffectsSection } from '../effects/EffectsSection'
import { MetersSection } from '../meters/MetersSection'
import { PreferencesSection } from '../preferences/PreferencesSection'
import { RoutingSection } from '../routing/RoutingSection'
import { SnapshotsSection } from '../snapshots/SnapshotsSection'

interface RoutingFxSectionEntry {
  /** Its `?part=` in the URL; its name is `mixing:routingFx.sections.<key>`, its line `routingFx.descriptions.<key>`. */
  key: string
  icon: LucideIcon
  /** What the section shows; it reads what it needs itself. */
  Panel: ComponentType
}

/** Routing & FX's sections, in the rail's order: everything on the console that isn't a strip. */
export const ROUTING_FX_SECTIONS = [
  { key: 'routing', icon: Cable, Panel: RoutingSection },
  { key: 'effects', icon: AudioWaveform, Panel: EffectsSection },
  { key: 'snapshots', icon: Camera, Panel: SnapshotsSection },
  { key: 'meters', icon: Gauge, Panel: MetersSection },
  { key: 'preferences', icon: Settings2, Panel: PreferencesSection },
] as const satisfies readonly RoutingFxSectionEntry[]

export type RoutingFxPart = (typeof ROUTING_FX_SECTIONS)[number]['key']

export function isRoutingFxPart(value: unknown): value is RoutingFxPart {
  return ROUTING_FX_SECTIONS.some((entry) => entry.key === value)
}
