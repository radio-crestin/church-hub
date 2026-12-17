import {
  BookOpenCheck,
  type LucideIcon,
  MonitorSmartphone,
  Settings2,
  ShieldCheck,
  SquareTerminal,
} from 'lucide-react'
import type { ComponentType } from 'react'

import { DevicesSection } from './DevicesSection'
import { MixingSettings } from './MixingSettings'
import { PreacherChannelCard } from './PreacherChannelCard'
import { useMixingConsole } from '../../hooks/useMixingConsole'
import { TerminalsSection } from '../../terminals/components/TerminalsSection'
import { Place } from '../places/Place'

interface SetupSectionEntry {
  /** Its `?section=` in the URL; its name is `mixing:setup.sections.<key>`. */
  key: string
  icon: LucideIcon
  /** What the section shows; it reads what it needs itself. */
  Panel: ComponentType
  /** It changes the mixer's setup: who may not gets the "ask someone who may" notice above it. */
  needsSetup?: boolean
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
    key: 'safety',
    icon: ShieldCheck,
    Panel: SafetySection,
    needsSetup: true,
  },
  {
    key: 'playbooks',
    icon: BookOpenCheck,
    Panel: () => <Place place="playbooks" icon={BookOpenCheck} />,
  },
  {
    key: 'terminals',
    icon: SquareTerminal,
    Panel: TerminalsSection,
  },
  { key: 'settings', icon: Settings2, Panel: MixingSettings },
] as const satisfies readonly SetupSectionEntry[]

export type SetupSection = (typeof SETUP_SECTIONS)[number]['key']
