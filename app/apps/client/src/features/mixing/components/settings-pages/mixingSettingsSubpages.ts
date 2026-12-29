import {
  AudioWaveform,
  Bot,
  Brain,
  Cable,
  Disc,
  Ear,
  LayoutTemplate,
  ListChecks,
  type LucideIcon,
  Mic,
  PanelsTopLeft,
  SlidersHorizontal,
  Users,
} from 'lucide-react'

import type {
  SettingsSubpageDef,
  SettingsVisibilityContext,
} from '~/features/settings/registry'
import { useAgentsSettingsStatus } from '../../agents/hooks/useAgentsSettingsStatus'
import { useHearingSettingsStatus } from '../../agents/hooks/useHearingSettingsStatus'
import { useMixersSettingsStatus } from '../../mixers/settings/useMixersSettingsStatus'

const canSetup = (ctx: SettingsVisibilityContext) =>
  ctx.hasPermission('mixing.setup')

/** A page's id, address, icon, name, the line that says what it holds and more words it is found by. */
const page = (id: string, icon: LucideIcon): SettingsSubpageDef => ({
  id,
  icon,
  to: `/settings/mixing/${id}`,
  labelKey: `mixing:settingsPages.rail.${id}`,
  descriptionKey: `mixing:settingsPages.overview.${id}`,
  searchWordsKey: `mixing:settingsPages.searchWords.${id}`,
})

const group = (groupKey: string, pages: SettingsSubpageDef[]) =>
  pages.map((subpage) => ({ ...subpage, groupKey }))

/**
 * Settings › Mixing's pages, in rail order (see `SettingsSubpageDef`), grouped
 * on its overview by what one comes for.
 */
export const MIXING_SETTINGS_SUBPAGES: SettingsSubpageDef[] = [
  ...group('mixing:settingsPages.groups.devices', [
    {
      ...page('devices', SlidersHorizontal),
      useStatus: useMixersSettingsStatus,
      settings: [
        'mixing:mixersPage.addTitle',
        'mixing:mixersPage.byAddress',
        'mixing:mixersPage.demo',
        'mixing:virtual.new.title',
        'mixing:setup.soloLoop.title',
        'mixing:mixersPage.backups',
        'mixing:routingFx.sections.preferences',
      ],
    },
    {
      ...page('console-setup', LayoutTemplate),
      settings: ['mixing:consoleSetup.plan'],
    },
    {
      ...page('recordings', Disc),
      settings: [
        'mixing:recordings.settings.soundCard',
        'mixing:recordings.settings.routingChoice',
        'mixing:recordings.settings.backups',
      ],
    },
    {
      ...page('effects', AudioWaveform),
      settings: [
        'mixing:hostFx.interface.title',
        'mixing:hostFx.interface.rateLabel',
        'mixing:hostFx.interface.bufferLabel',
        'mixing:hostFx.plugins.allow',
        'mixing:hostFx.plugins.manage',
      ],
    },
  ]),
  ...group('mixing:settingsPages.groups.band', [
    page('stage', Mic),
    page('people', Users),
    page('equipment', Cable),
  ]),
  ...group('mixing:settingsPages.groups.agents', [
    {
      ...page('agents', Bot),
      // Connecting an agent hands it the agent token: Mixing setup.
      visible: canSetup,
      pcOnly: true,
      useStatus: useAgentsSettingsStatus,
      settings: [
        'mixing:agents.connect.title',
        'mixing:agents.connect.clients.claude-code',
        'mixing:agents.connect.clients.codex',
        'mixing:agents.connect.clients.claude-desktop',
        'mixing:agents.permissions.title',
        'mixing:terminals.otherDevices.label',
        'mixing:setup.preacher.title',
      ],
    },
    page('playbooks', ListChecks),
    {
      ...page('memory', Brain),
      pcOnly: true,
      settings: [
        'mixing:agents.memory.scopes.device',
        'mixing:agents.memory.scopes.room',
      ],
    },
    {
      ...page('analysis', Ear),
      // It chooses where the church's audio may go: Mixing setup.
      visible: canSetup,
      pcOnly: true,
      useStatus: useHearingSettingsStatus,
      settings: [
        'mixing:agents.hearing.allow',
        'mixing:agents.hearing.provider',
        'mixing:agents.hearing.codex',
        'mixing:agents.analysis.allow',
        'mixing:agents.analysis.autoInstall',
        'mixing:agents.analysis.rust',
      ],
    },
  ]),
  ...group('mixing:settingsPages.groups.device', [
    {
      ...page('layout', PanelsTopLeft),
      settings: ['mixing:settings.strips.title', 'mixing:settings.panes.title'],
    },
  ]),
]
