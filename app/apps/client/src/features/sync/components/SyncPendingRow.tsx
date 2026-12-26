import type { LucideIcon } from 'lucide-react'
import {
  BookMarked,
  Bookmark,
  CalendarDays,
  FolderOpen,
  Guitar,
  ListMusic,
  Music,
  Settings,
  Shield,
  StickyNote,
  Tag,
  Tags,
  User,
} from 'lucide-react'
import { useTranslation } from 'react-i18next'

import type { SyncEntityType, SyncPendingEntry } from '../service'
import { formatRelativeTime } from '../utils/formatRelativeTime'
import { syncedTitle } from '../utils/syncedTitle'

const ENTITY_ICONS: Record<SyncEntityType, LucideIcon> = {
  song: Music,
  song_category: Tag,
  song_group: FolderOpen,
  schedule: CalendarDays,
  song_tag: Tags,
  song_bookmark: Bookmark,
  song_bookmark_note: StickyNote,
  bible_bookmark: BookMarked,
  bible_bookmark_note: StickyNote,
  music_playlist: ListMusic,
  setting: Settings,
  role: Shield,
  user: User,
  chord_version: Guitar,
  user_chord_choice: Guitar,
}

/** One queued local change: its kind's icon, its title and when it was made. */
export function SyncPendingRow({ entry }: { entry: SyncPendingEntry }) {
  const { t, i18n } = useTranslation('settings')
  const Icon = ENTITY_ICONS[entry.entityType]

  return (
    <li className="flex items-center gap-2 py-1.5">
      <span
        data-tooltip={t(`sections.sync.changes.entity.${entry.entityType}`)}
        className="flex-shrink-0 text-fg-label"
      >
        <Icon strokeWidth={1.5} className="h-4 w-4" />
      </span>
      <span className="min-w-0 flex-1 truncate text-sm text-fg-body">
        {syncedTitle(entry.entityType, entry.title, t)}
      </span>
      <span className="flex-shrink-0 text-xs text-fg-hint tabular-nums">
        {formatRelativeTime(entry.queuedAt * 1000, i18n.language)}
      </span>
    </li>
  )
}
