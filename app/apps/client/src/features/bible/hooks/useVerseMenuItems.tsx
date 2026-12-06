import { Bookmark, Copy } from 'lucide-react'
import { useCallback } from 'react'
import { useTranslation } from 'react-i18next'

import type { ContextMenuItem } from '~/ui/menu'
import { useToast } from '~/ui/toast'
import { useToggleVerseBookmark } from './useToggleVerseBookmark'
import type { BibleBookmarkStyleRange } from '../service'

/** What a verse's menu needs to know about it, from the reader or a search. */
export interface VerseMenuTarget {
  id: number
  translationId: number
  bookCode: string
  bookName: string
  chapter: number
  verse: number
  text: string
}

interface VerseMenuOptions {
  /** The live highlights to keep with a new bookmark of this verse. */
  styleRangesFor?: (verseId: number) => BibleBookmarkStyleRange[]
  /**
   * Rows the page adds after Marcaje, e.g. "Add to presentation", which lives
   * in the schedules feature.
   */
  extraItems?: (verse: VerseMenuTarget) => ContextMenuItem[]
}

/**
 * The verse rows every verse menu shares: Marcaje, the page's own rows, then
 * copying the verse. The list adds its own first row (show it, or open it).
 */
export function useVerseMenuItems({
  styleRangesFor,
  extraItems,
}: VerseMenuOptions) {
  const { t } = useTranslation('bible')
  const { showToast } = useToast()
  const { isBookmarked, toggle } = useToggleVerseBookmark()

  return useCallback(
    (verse: VerseMenuTarget): ContextMenuItem[] => {
      const bookmarked = isBookmarked(verse.id)
      const reference = `${verse.bookName} ${verse.chapter}:${verse.verse}`
      const items: ContextMenuItem[] = [
        {
          id: 'bookmark',
          label: bookmarked ? t('bookmarks.remove') : t('bookmarks.add'),
          icon: (
            <Bookmark
              strokeWidth={1.5}
              fill={bookmarked ? 'currentColor' : 'none'}
              className={bookmarked ? 'text-bookmark' : undefined}
            />
          ),
          onSelect: () => toggle(verse.id, styleRangesFor?.(verse.id)),
          separatorBefore: true,
          testId: 'verse-menu-bookmark',
        },
        ...(extraItems?.(verse) ?? []),
      ]
      // The clipboard needs a secure page: the desktop app and localhost.
      if (navigator.clipboard) {
        items.push({
          id: 'copy',
          label: t('contextMenu.copy'),
          icon: <Copy strokeWidth={1.5} />,
          onSelect: () =>
            navigator.clipboard
              .writeText(`${reference}\n${verse.text}`)
              .then(() => showToast(t('contextMenu.copied'), 'success'))
              .catch(() => showToast(t('contextMenu.copyFailed'), 'error')),
          separatorBefore: true,
          testId: 'verse-menu-copy',
        })
      }
      return items
    },
    [t, showToast, isBookmarked, toggle, styleRangesFor, extraItems],
  )
}
