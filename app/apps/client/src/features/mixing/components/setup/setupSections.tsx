import {
  BookOpenCheck,
  type LucideIcon,
  MonitorSmartphone,
  ShieldCheck,
  SquareTerminal,
} from 'lucide-react'
import type { ComponentType } from 'react'

import { DevicesSection } from './DevicesSection'
import { PreacherChannelCard } from './PreacherChannelCard'
import { PlaybooksSection } from '../../agents/components/playbooks/PlaybooksSection'
import { useMixingConsole } from '../../hooks/useMixingConsole'
import { Place } from '../places/Place'

interface SetupSectionEntry {
  /** Its `?section=` in the URL; its name is `mixing:setup.sections.<key>`. */
  key: string
  icon: LucideIcon
  /** Its group in the rail, named `mixing:setup.groups.<group>`. */
  group: 'console' | 'agents'
  /** The line under its title (`mixing` namespace). */
  descriptionKey: string
  /** What the section shows; it reads what it needs itself. */
  Panel: ComponentType
  /** It changes the mixer's setup: who may not gets the "ask someone who may" notice above it. */
  needsSetup?: boolean
}

function SafetySection() {
  const { canSetup } = useMixingConsole()
  return <PreacherChannelCard canSetup={canSetup} />
}

function TerminalsSection() {
  return <Place place="terminals" icon={SquareTerminal} titled={false} />
}

/**
 * Setup's sections, the workspace's own tools, in the order its rail shows
 * them; settings live in Settings › Mixing. A later area adds its section
 * as one entry here (plus its `setup.sections.<key>` string), and the rail,
 * the route and the panel follow.
 */
export const SETUP_SECTIONS = [
  {
    key: 'devices',
    icon: MonitorSmartphone,
    group: 'console',
    descriptionKey: 'setup.descriptions.devices',
    Panel: DevicesSection,
    needsSetup: true,
  },
  {
    key: 'safety',
    icon: ShieldCheck,
    group: 'console',
    descriptionKey: 'setup.descriptions.safety',
    Panel: SafetySection,
    needsSetup: true,
  },
  {
    key: 'playbooks',
    icon: BookOpenCheck,
    group: 'agents',
    descriptionKey: 'agents.playbooks.description',
    Panel: PlaybooksSection,
  },
  {
    key: 'terminals',
    icon: SquareTerminal,
    group: 'agents',
    descriptionKey: 'places.terminals.description',
    Panel: TerminalsSection,
  },
] as const satisfies readonly SetupSectionEntry[]

/** The rail's groups of sections, in order. */
export const SETUP_GROUPS = ['console', 'agents'] as const

export type SetupSection = (typeof SETUP_SECTIONS)[number]['key']
