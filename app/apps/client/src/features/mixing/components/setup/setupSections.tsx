import {
  AudioLines,
  BookOpenCheck,
  type LucideIcon,
  Mic,
  MonitorSmartphone,
  SlidersHorizontal,
  Users,
} from 'lucide-react'
import type { ComponentType } from 'react'

import { DevicesSection } from './DevicesSection'
import type { SetupSection } from './setupSectionKeys'
import { PlaybooksSection } from '../../agents/components/playbooks/PlaybooksSection'
import { ConsoleSetupSection } from '../../console-setup/components/ConsoleSetupSection'
import { EquipmentSection } from '../../equipment/components/EquipmentSection'
import { PeopleSection } from '../../people/components/PeopleSection'
import { StageSection } from '../../stage/components/StageSection'

/** The rail's groups of sections, in order. */
export const SETUP_GROUPS = ['console', 'band', 'agents'] as const

interface SetupSectionEntry {
  icon: LucideIcon
  /** Its group in the rail, named `mixing:setup.groups.<group>`. */
  group: (typeof SETUP_GROUPS)[number]
  /** The line atop its page (`mixing` namespace). */
  descriptionKey: string
  /** What the section shows; it reads what it needs itself. */
  Panel: ComponentType
  /** It changes the mixer's setup: who may not gets the "ask someone who may" notice above it. */
  needsSetup?: boolean
  /** Its add buttons (SetupToolbar) sit in its header, right of its title. */
  headerActions?: boolean
}

/**
 * Setup's sections, the workspace's own tools; settings live in Settings ›
 * Mixing. A later area adds its section as one entry here (plus its key in
 * setupSectionKeys.ts, the `?section=` in the URL, and its
 * `setup.sections.<key>` string), and the rail, the route and the panel
 * follow.
 */
export const SETUP_SECTIONS: Record<SetupSection, SetupSectionEntry> = {
  devices: {
    icon: MonitorSmartphone,
    group: 'console',
    descriptionKey: 'setup.descriptions.devices',
    Panel: DevicesSection,
    needsSetup: true,
  },
  'console-setup': {
    icon: SlidersHorizontal,
    group: 'console',
    descriptionKey: 'consoleSetup.description',
    Panel: ConsoleSetupSection,
    needsSetup: true,
  },
  stage: {
    icon: Mic,
    group: 'band',
    descriptionKey: 'stage.description',
    Panel: StageSection,
    needsSetup: true,
    headerActions: true,
  },
  people: {
    icon: Users,
    group: 'band',
    descriptionKey: 'people.description',
    Panel: PeopleSection,
    needsSetup: true,
    headerActions: true,
  },
  equipment: {
    icon: AudioLines,
    group: 'band',
    descriptionKey: 'equipment.description',
    Panel: EquipmentSection,
    needsSetup: true,
    headerActions: true,
  },
  playbooks: {
    icon: BookOpenCheck,
    group: 'agents',
    descriptionKey: 'agents.playbooks.description',
    Panel: PlaybooksSection,
  },
}
