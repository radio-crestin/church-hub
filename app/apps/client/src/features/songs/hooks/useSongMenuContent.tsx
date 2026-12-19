import { useNavigate } from '@tanstack/react-router'
import {
  Bookmark,
  ExternalLink,
  FileText,
  MonitorPlay,
  Pencil,
} from 'lucide-react'
import { useCallback } from 'react'
import { useTranslation } from 'react-i18next'

import { usePresentTemporarySong } from '~/features/presentation'
import { useProposeMenuItem } from '~/features/proposals/hooks/useProposeMenuItem'
import { usePermissions } from '~/provider/permissions-provider'
import type { ContextMenuContent, ContextMenuItem } from '~/ui/menu'
import { preferredSongEditorMode } from '../utils/preferredSongEditorMode'

export interface SongMenuTarget {
  id: number
  title: string
}

interface SongMenuOptions {
  onOpen: (songId: number) => void
  onOpenInWindow?: (songId: number, title: string) => void
  isBookmarked: (songId: number) => boolean
  onToggleBookmark: (songId: number) => void
  /**
   * Rows the page adds after Marcaje, e.g. "Add to presentation": the
   * schedules feature imports from songs, so songs cannot reach back for it.
   */
  extraItems?: (song: SongMenuTarget) => ContextMenuItem[]
}

/**
 * A song row's right-click menu: the actions the song already has elsewhere
 * (its row buttons, Marcaje, the song page), in one place.
 */
export function useSongMenuContent({
  onOpen,
  onOpenInWindow,
  isBookmarked,
  onToggleBookmark,
  extraItems,
}: SongMenuOptions) {
  const { t } = useTranslation('songs')
  const { hasPermission } = usePermissions()
  const navigate = useNavigate()
  const { mutate: presentSong } = usePresentTemporarySong()
  const proposeItem = useProposeMenuItem()

  return useCallback(
    (song: SongMenuTarget): ContextMenuContent => {
      const bookmarked = isBookmarked(song.id)
      const items: ContextMenuItem[] = [
        {
          id: 'open',
          label: t('contextMenu.open'),
          icon: <FileText strokeWidth={1.5} />,
          shortcut: 'Enter',
          onSelect: () => onOpen(song.id),
          testId: 'song-menu-open',
        },
      ]
      if (hasPermission('songs.present_now')) {
        items.push({
          id: 'present',
          label: t('bookmarks.present'),
          icon: <MonitorPlay strokeWidth={1.5} />,
          // Same as Marcaje's play button: first slide on screen, song open.
          onSelect: () => {
            presentSong({ songId: song.id, slideIndex: 0 })
            onOpen(song.id)
          },
          testId: 'song-menu-present',
        })
      }
      const propose = proposeItem({
        target: { kind: 'song', songId: song.id, slideIndex: null },
        label: song.title,
      })
      if (propose) items.push(propose)
      if (onOpenInWindow) {
        items.push({
          id: 'open-window',
          label: t('contextMenu.openInNewWindow'),
          icon: <ExternalLink strokeWidth={1.5} />,
          shortcut: 'CommandOrControl+Click',
          onSelect: () => onOpenInWindow(song.id, song.title),
          testId: 'song-menu-open-window',
        })
      }
      items.push({
        id: 'bookmark',
        label: bookmarked ? t('bookmarks.remove') : t('bookmarks.add'),
        icon: (
          <Bookmark
            strokeWidth={1.5}
            fill={bookmarked ? 'currentColor' : 'none'}
            className={bookmarked ? 'text-bookmark' : undefined}
          />
        ),
        onSelect: () => onToggleBookmark(song.id),
        separatorBefore: true,
        testId: 'song-menu-bookmark',
      })
      items.push(...(extraItems?.(song) ?? []))
      if (hasPermission('songs.edit')) {
        items.push({
          id: 'edit',
          label: t('bookmarks.editSong'),
          icon: <Pencil strokeWidth={1.5} />,
          onSelect: () =>
            navigate({
              to: '/songs/$songId',
              params: { songId: String(song.id) },
              search: { edit: preferredSongEditorMode() },
            }),
          separatorBefore: true,
          testId: 'song-menu-edit',
        })
      }
      return { label: song.title, items }
    },
    [
      t,
      hasPermission,
      navigate,
      presentSong,
      proposeItem,
      onOpen,
      onOpenInWindow,
      isBookmarked,
      onToggleBookmark,
      extraItems,
    ],
  )
}
