import type { NavigateOptions } from '@tanstack/react-router'
import {
  Book,
  BookOpen,
  Globe,
  ImageIcon,
  type LucideIcon,
  Music,
  VideoIcon,
} from 'lucide-react'

import type { TemporaryContent } from '../types'

/** What is live, as a link back to where it came from. */
export interface ContentLink {
  Icon: LucideIcon
  label: string
  target: NavigateOptions
}

/**
 * The icon, name and page of what is live; none for content followed
 * elsewhere (a presentation's video item, on its presentation).
 */
export function contentLink(
  content: TemporaryContent,
  kindLabel: (kind: 'image' | 'video') => string,
): ContentLink | null {
  switch (content.type) {
    case 'song': {
      const { songId, title } = content.data
      return {
        Icon: Music,
        label: title,
        target: {
          to: '/songs/$songId',
          params: { songId: String(songId) },
        } as NavigateOptions,
      }
    }

    case 'bible': {
      const { bookId, bookName, chapter, currentVerseIndex, reference } =
        content.data
      return {
        Icon: Book,
        label: reference,
        target: {
          to: '/bible',
          search: {
            book: bookId,
            bookName,
            chapter,
            verse: currentVerseIndex + 1,
          },
        } as NavigateOptions,
      }
    }

    case 'bible_passage': {
      const { bookId, bookName, startChapter, verses, currentVerseIndex } =
        content.data
      const verse = verses[currentVerseIndex]?.verse ?? 1
      return {
        Icon: BookOpen,
        label: `${bookName} ${startChapter}:${verse}`,
        target: {
          to: '/bible',
          search: {
            ...(bookId && { book: bookId }),
            bookName,
            chapter: startChapter,
            verse,
          },
        } as NavigateOptions,
      }
    }

    // A file presented from the gallery leads back to it.
    case 'image':
    case 'video': {
      if (content.type === 'video' && content.data.scheduleId) return null
      return {
        Icon: content.type === 'video' ? VideoIcon : ImageIcon,
        label: kindLabel(content.type),
        target: { to: '/gallery' } as NavigateOptions,
      }
    }

    // Its page is the control room, where it is worked.
    case 'web_page':
      return {
        Icon: Globe,
        label: content.data.title,
        target: { to: '/present' } as NavigateOptions,
      }

    default:
      return null
  }
}
