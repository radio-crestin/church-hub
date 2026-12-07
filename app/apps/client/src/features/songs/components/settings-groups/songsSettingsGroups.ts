import type { ComponentType } from 'react'

import { GetSongsGroup } from './GetSongsGroup'
import { ShareSongsGroup } from './ShareSongsGroup'
import { SongSearchGroup } from './SongSearchGroup'
import { YourSongsGroup } from './YourSongsGroup'

/**
 * Settings › Songs' groups, in page order. Each is self-contained under a
 * stable id (its section's DOM id), so it can become its own subpage.
 */
export const SONGS_SETTINGS_GROUPS: ReadonlyArray<{
  id: string
  Component: ComponentType
}> = [
  { id: 'your-songs', Component: YourSongsGroup },
  { id: 'get-songs', Component: GetSongsGroup },
  { id: 'share-songs', Component: ShareSongsGroup },
  { id: 'song-search', Component: SongSearchGroup },
]
