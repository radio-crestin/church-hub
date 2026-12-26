import {
  Bot,
  Brain,
  Ear,
  FlaskConical,
  PanelsTopLeft,
  SlidersHorizontal,
} from 'lucide-react'

import type {
  SettingsSubpageDef,
  SettingsVisibilityContext,
} from '~/features/settings/registry'
import { useAgentsSettingsStatus } from '../../agents/hooks/useAgentsSettingsStatus'
import { useHearingSettingsStatus } from '../../agents/hooks/useHearingSettingsStatus'
import { usePythonSettingsStatus } from '../../agents/hooks/usePythonSettingsStatus'
import { useMixersSettingsStatus } from '../../mixers/settings/useMixersSettingsStatus'

const canSetup = (ctx: SettingsVisibilityContext) =>
  ctx.hasPermission('mixing.setup')

/** Settings › Mixing's pages, in rail order (see `SettingsSubpageDef`). */
export const MIXING_SETTINGS_SUBPAGES: SettingsSubpageDef[] = [
  {
    id: 'mixers',
    labelKey: 'mixing:settingsPages.rail.mixers',
    descriptionKey: 'mixing:settingsPages.overview.mixers',
    icon: SlidersHorizontal,
    to: '/settings/mixing/mixers',
    useStatus: useMixersSettingsStatus,
    settings: [
      'mixing:mixersPage.addTitle',
      'mixing:mixersPage.byAddress',
      'mixing:mixersPage.demo',
      'mixing:setup.soloLoop.title',
      'mixing:mixersPage.backups',
    ],
  },
  {
    id: 'layout',
    labelKey: 'mixing:settingsPages.rail.layout',
    descriptionKey: 'mixing:settingsPages.overview.layout',
    icon: PanelsTopLeft,
    to: '/settings/mixing/layout',
    settings: [
      'mixing:settings.strips.title',
      'mixing:settings.infoLine.label',
      'mixing:settings.panes.title',
    ],
  },
  {
    id: 'agents',
    labelKey: 'mixing:settingsPages.rail.agents',
    descriptionKey: 'mixing:settingsPages.overview.agents',
    icon: Bot,
    to: '/settings/mixing/agents',
    // Connecting an agent hands it the agent token: Mixing setup.
    visible: canSetup,
    useStatus: useAgentsSettingsStatus,
    settings: [
      'mixing:agents.connect.title',
      'mixing:agents.connect.clients.claude-code',
      'mixing:agents.connect.clients.codex',
      'mixing:agents.connect.clients.claude-desktop',
      'mixing:agents.permissions.title',
    ],
  },
  {
    id: 'memory',
    labelKey: 'mixing:settingsPages.rail.memory',
    descriptionKey: 'mixing:settingsPages.overview.memory',
    icon: Brain,
    to: '/settings/mixing/memory',
    settings: [
      'mixing:agents.memory.scopes.device',
      'mixing:agents.memory.scopes.room',
    ],
  },
  {
    id: 'python',
    labelKey: 'mixing:settingsPages.rail.python',
    descriptionKey: 'mixing:settingsPages.overview.python',
    icon: FlaskConical,
    to: '/settings/mixing/python',
    visible: canSetup,
    useStatus: usePythonSettingsStatus,
    settings: [
      'mixing:agents.analysis.allow',
      'mixing:agents.analysis.autoInstall',
      'mixing:agents.analysis.rust',
    ],
  },
  {
    id: 'hearing',
    labelKey: 'mixing:settingsPages.rail.hearing',
    descriptionKey: 'mixing:settingsPages.overview.hearing',
    icon: Ear,
    to: '/settings/mixing/hearing',
    // It chooses where the church's audio may go: Mixing setup.
    visible: canSetup,
    useStatus: useHearingSettingsStatus,
    settings: [
      'mixing:agents.hearing.allow',
      'mixing:agents.hearing.provider',
      'mixing:agents.hearing.codex',
    ],
  },
]
