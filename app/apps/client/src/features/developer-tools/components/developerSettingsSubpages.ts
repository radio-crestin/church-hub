import { Bug, Code, Database } from 'lucide-react'

import type { SettingsSubpageDef } from '~/features/settings/registry'

/** Settings › Developer's pages, in sidebar order (see `SettingsSubpageDef`). */
export const DEVELOPER_SETTINGS_SUBPAGES: SettingsSubpageDef[] = [
  {
    id: 'debugging',
    labelKey: 'settings:developerPages.debugging.title',
    descriptionKey: 'settings:developerPages.overview.debugging',
    icon: Bug,
    to: '/settings/developer/debugging',
    settings: [
      'settings:sections.debug.title',
      'settings:sections.logs.card.title',
    ],
  },
  {
    id: 'api',
    labelKey: 'settings:developerPages.api.title',
    descriptionKey: 'settings:developerPages.overview.api',
    icon: Code,
    to: '/settings/developer/api',
    settings: [
      'settings:sections.apiDocs.title',
      'settings:sections.systemToken.title',
    ],
  },
  {
    id: 'database',
    labelKey: 'settings:developerPages.database.title',
    descriptionKey: 'settings:developerPages.overview.database',
    icon: Database,
    to: '/settings/developer/database',
    // The database of the computer running Church Hub.
    visible: (ctx) => ctx.isLocalhost,
    settings: [
      'settings:sections.searchIndex.card.title',
      'settings:sections.database.title',
      'settings:sections.factoryReset.title',
    ],
  },
]
