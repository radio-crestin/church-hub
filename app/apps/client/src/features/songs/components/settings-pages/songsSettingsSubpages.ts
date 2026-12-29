import { Download, FileMusic, Search, Share2 } from 'lucide-react'

import type { SettingsSubpageDef } from '~/features/settings/registry'
import {
  useGetSongsSettingsStatus,
  useShareSongsSettingsStatus,
  useSongSearchSettingsStatus,
} from '../../hooks/useSongsSettingsStatus'

/** Settings › Songs' pages, in sidebar order (see `SettingsSubpageDef`). */
export const SONGS_SETTINGS_SUBPAGES: SettingsSubpageDef[] = [
  {
    id: 'your-songs',
    labelKey: 'songs:settingsGroups.yours.title',
    descriptionKey: 'songs:settingsPages.overview.yours',
    icon: FileMusic,
    to: '/settings/songs/your-songs',
    settings: [
      'songs:editorLayout.title',
      'settings:sections.categories.title',
      'settings:sections.tags.title',
      'settings:sections.importExport.title',
      'settings:sections.importExport.import.title',
      'settings:sections.importExport.export.title',
    ],
  },
  {
    id: 'get-songs',
    labelKey: 'songs:settingsGroups.receive.title',
    descriptionKey: 'songs:settingsPages.overview.receive',
    icon: Download,
    to: '/settings/songs/get-songs',
    // Songs from other churches arrive on the church PC.
    desktopOnly: true,
    useStatus: useGetSongsSettingsStatus,
    settings: [
      'songDiscovery:libraries.title',
      'songDiscovery:songSources.links.title',
      'songDiscovery:settings.title',
      'songDiscovery:settings.enableLabel',
    ],
  },
  {
    id: 'share-songs',
    labelKey: 'songs:settingsGroups.share.title',
    descriptionKey: 'songs:settingsPages.overview.share',
    icon: Share2,
    to: '/settings/songs/share-songs',
    useStatus: useShareSongsSettingsStatus,
    settings: [
      'songDiscovery:songSources.share.title',
      'songLibrary:submit.title',
      'songDiscovery:songSources.export.title',
      'songDiscovery:songSources.storage.title',
      'songDiscovery:songSources.publish.title',
    ],
  },
  {
    id: 'song-search',
    labelKey: 'songs:settingsGroups.search.title',
    descriptionKey: 'songs:settingsPages.overview.search',
    icon: Search,
    to: '/settings/songs/song-search',
    useStatus: useSongSearchSettingsStatus,
    settings: [
      'settings:sections.synonyms.title',
      'settings:sections.aiSearch.title',
    ],
  },
]
