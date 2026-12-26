import {
  AudioWaveform,
  Cable,
  Camera,
  Gauge,
  type LucideIcon,
  Settings2,
} from 'lucide-react'
import type { ComponentType } from 'react'

import type { RoutingFxPart } from './routingFxParts'
import { EffectsSection } from '../effects/EffectsSection'
import { MetersSection } from '../meters/MetersSection'
import { PreferencesSection } from '../preferences/PreferencesSection'
import { RoutingSection } from '../routing/RoutingSection'
import { SnapshotsSection } from '../snapshots/SnapshotsSection'

interface RoutingFxSectionEntry {
  icon: LucideIcon
  /** What the section shows; it reads what it needs itself. */
  Panel: ComponentType
}

/**
 * Routing & FX's sections: everything on the console that isn't a strip.
 * Each one's key is its `?part=` in the URL, and names it
 * (`mixing:routingFx.sections.<key>`).
 */
export const ROUTING_FX_SECTIONS: Record<RoutingFxPart, RoutingFxSectionEntry> =
  {
    routing: { icon: Cable, Panel: RoutingSection },
    effects: { icon: AudioWaveform, Panel: EffectsSection },
    snapshots: { icon: Camera, Panel: SnapshotsSection },
    meters: { icon: Gauge, Panel: MetersSection },
    preferences: { icon: Settings2, Panel: PreferencesSection },
  }
