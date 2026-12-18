import {
  AudioLines,
  BookOpenCheck,
  Bot,
  Brain,
  type LucideIcon,
  Mic,
  MonitorSmartphone,
  Settings2,
  ShieldCheck,
  SlidersHorizontal,
  SquareTerminal,
  Users,
} from 'lucide-react'
import type { ComponentType } from 'react'

import { DevicesSection } from './DevicesSection'
import { MixingSettings } from './MixingSettings'
import { PreacherChannelCard } from './PreacherChannelCard'
import { AgentsSection } from '../../agents/components/AgentsSection'
import { MemorySection } from '../../agents/components/memory/MemorySection'
import { PlaybooksSection } from '../../agents/components/playbooks/PlaybooksSection'
import { ConsoleSetupSection } from '../../console-setup/components/ConsoleSetupSection'
import { EquipmentSection } from '../../equipment/components/EquipmentSection'
import { useMixingConsole } from '../../hooks/useMixingConsole'
import { PeopleSection } from '../../people/components/PeopleSection'
import { StageSection } from '../../stage/components/StageSection'
import { Place } from '../places/Place'

interface SetupSectionEntry {
  /** Its `?section=` in the URL; its name is `mixing:setup.sections.<key>`. */
  key: string
  icon: LucideIcon
  /** What the section shows; it reads what it needs itself. */
  Panel: ComponentType
  /** It changes the mixer's setup: who may not gets the "ask someone who may" notice above it. */
  needsSetup?: boolean
  /** A list with an editor beside it: the section takes the page's width. */
  wide?: boolean
}

function SafetySection() {
  const { canSetup } = useMixingConsole()
  return <PreacherChannelCard canSetup={canSetup} />
}

/**
 * Setup's sections, in the order its list shows them. A later area adds its
 * section as one entry here (plus its `setup.sections.<key>` string), and the
 * list, the route and the panel follow.
 */
export const SETUP_SECTIONS = [
  {
    key: 'devices',
    icon: MonitorSmartphone,
    Panel: DevicesSection,
    needsSetup: true,
  },
  {
    key: 'stage',
    icon: Mic,
    Panel: StageSection,
    needsSetup: true,
    wide: true,
  },
  {
    key: 'people',
    icon: Users,
    Panel: PeopleSection,
    needsSetup: true,
    wide: true,
  },
  {
    key: 'equipment',
    icon: AudioLines,
    Panel: EquipmentSection,
    needsSetup: true,
    wide: true,
  },
  {
    key: 'console-setup',
    icon: SlidersHorizontal,
    Panel: ConsoleSetupSection,
    needsSetup: true,
    wide: true,
  },
  {
    key: 'safety',
    icon: ShieldCheck,
    Panel: SafetySection,
    needsSetup: true,
  },
  { key: 'agents', icon: Bot, Panel: AgentsSection, needsSetup: true },
  {
    key: 'playbooks',
    icon: BookOpenCheck,
    Panel: PlaybooksSection,
  },
  { key: 'memory', icon: Brain, Panel: MemorySection },
  {
    key: 'terminals',
    icon: SquareTerminal,
    Panel: () => <Place place="terminals" icon={SquareTerminal} />,
  },
  { key: 'settings', icon: Settings2, Panel: MixingSettings },
] as const satisfies readonly SetupSectionEntry[]

export type SetupSection = (typeof SETUP_SECTIONS)[number]['key']
