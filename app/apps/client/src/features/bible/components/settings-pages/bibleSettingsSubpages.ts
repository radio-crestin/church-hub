import { Languages, MonitorPlay, Search } from 'lucide-react'

import type { SettingsSubpageDef } from '~/features/settings/registry'
import {
  useBibleSearchSettingsStatus,
  useBibleTranslationsSettingsStatus,
} from '../../hooks/useBibleSettingsStatus'

/** Settings › Bible's pages, in sidebar order (see `SettingsSubpageDef`). */
export const BIBLE_SETTINGS_SUBPAGES: SettingsSubpageDef[] = [
  {
    id: 'translations',
    labelKey: 'bible:settingsPages.translations.title',
    descriptionKey: 'bible:settingsPages.overview.translations',
    icon: Languages,
    to: '/settings/bible/translations',
    useStatus: useBibleTranslationsSettingsStatus,
    settings: [
      'settings:sections.bible.title',
      'bible:settings.download.title',
      'bible:settings.import.title',
    ],
  },
  {
    id: 'presenting',
    labelKey: 'bible:settingsPages.presenting.title',
    descriptionKey: 'bible:settingsPages.overview.presenting',
    icon: MonitorPlay,
    to: '/settings/bible/presenting',
    settings: [
      'bible:settings.autoPresent.label',
      'bible:settings.readingSpeed.title',
    ],
  },
  {
    id: 'search',
    labelKey: 'bible:settingsPages.search.title',
    descriptionKey: 'bible:settingsPages.overview.search',
    icon: Search,
    to: '/settings/bible/search',
    useStatus: useBibleSearchSettingsStatus,
    settings: ['settings:sections.bibleAiSearch.title'],
  },
]
