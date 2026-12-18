import {
  AudioLines,
  BookOpenCheck,
  DoorOpen,
  type LucideIcon,
  Mic,
  MonitorSmartphone,
  ShieldCheck,
  SlidersHorizontal,
  Users,
} from 'lucide-react'
import type { ComponentType } from 'react'

import { DevicesSection } from './DevicesSection'
import { PreacherChannelCard } from './PreacherChannelCard'
import { PlaybooksSection } from '../../agents/components/playbooks/PlaybooksSection'
import { ConsoleSetupSection } from '../../console-setup/components/ConsoleSetupSection'
import { EquipmentSection } from '../../equipment/components/EquipmentSection'
import { useMixingConsole } from '../../hooks/useMixingConsole'
import { PeopleSection } from '../../people/components/PeopleSection'
import { RoomsView } from '../../rooms/components/RoomsView'
import { StageSection } from '../../stage/components/StageSection'

/** The rail's groups of sections, in order. */
export const SETUP_GROUPS = ['console', 'band', 'agents'] as const

interface SetupSectionEntry {
  /** Its `?section=` in the URL; its name is `mixing:setup.sections.<key>`. */
  key: string
  icon: LucideIcon
  /** Its group in the rail, named `mixing:setup.groups.<group>`. */
  group: (typeof SETUP_GROUPS)[number]
  /** The line under its title (`mixing` namespace). */
  descriptionKey: string
  /** What the section shows; it reads what it needs itself. */
  Panel: ComponentType
  /** It changes the mixer's setup: who may not gets the "ask someone who may" notice above it. */
  needsSetup?: boolean
  /** Its add buttons (SetupToolbar) sit on its description's line. */
  headerActions?: boolean
}

function SafetySection() {
  const { canSetup } = useMixingConsole()
  return <PreacherChannelCard canSetup={canSetup} />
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
    key: 'console-setup',
    icon: SlidersHorizontal,
    group: 'console',
    descriptionKey: 'consoleSetup.description',
    Panel: ConsoleSetupSection,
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
    key: 'rooms',
    icon: DoorOpen,
    group: 'console',
    descriptionKey: 'setup.descriptions.rooms',
    Panel: RoomsView,
  },
  {
    key: 'stage',
    icon: Mic,
    group: 'band',
    descriptionKey: 'stage.description',
    Panel: StageSection,
    needsSetup: true,
    headerActions: true,
  },
  {
    key: 'people',
    icon: Users,
    group: 'band',
    descriptionKey: 'people.description',
    Panel: PeopleSection,
    needsSetup: true,
    headerActions: true,
  },
  {
    key: 'equipment',
    icon: AudioLines,
    group: 'band',
    descriptionKey: 'equipment.description',
    Panel: EquipmentSection,
    needsSetup: true,
    headerActions: true,
  },
  {
    key: 'playbooks',
    icon: BookOpenCheck,
    group: 'agents',
    descriptionKey: 'agents.playbooks.description',
    Panel: PlaybooksSection,
  },
] as const satisfies readonly SetupSectionEntry[]

export type SetupSection = (typeof SETUP_SECTIONS)[number]['key']
