import { BookX, ChevronLeft, ChevronRight } from 'lucide-react'
import { useState } from 'react'
import { useTranslation } from 'react-i18next'

import bibleBooksEn from '~/i18n/locales/en/bibleBooks.json'
import bibleBooksRo from '~/i18n/locales/ro/bibleBooks.json'
import { Button } from '~/ui/button'
import { EmptyState } from '~/ui/page'
import { NativeSelect } from '~/ui/select'
import { useBible } from '../hooks/useBible'
import {
  type BibleLanguage,
  RADIO_CRESTIN_BIBLES,
} from '../service/radioCrestinBible'
import { type BiblePlace, stepChapter } from '../utils/stepChapter'

const BOOK_NAMES: Record<BibleLanguage, Record<string, { name: string }>> = {
  en: bibleBooksEn,
  ro: bibleBooksRo,
}

/** Radio Crestin's Bible in the app's language, read a chapter at a time. */
export function BrowseBible() {
  const { t, i18n } = useTranslation('settings')
  const language: BibleLanguage = i18n.resolvedLanguage === 'ro' ? 'ro' : 'en'
  const bible = useBible(language)
  const [place, setPlace] = useState<BiblePlace>({ book: 0, chapter: 0 })

  if (bible.isPending) {
    return <div className="h-64 rounded-xl bg-field" aria-busy="true" />
  }
  const books = bible.data ?? []
  if (books.length === 0) {
    return (
      <EmptyState
        icon={BookX}
        title={t('sections.apiUrl.browse.bible.unavailable')}
        action={
          <Button variant="outline" onClick={() => bible.refetch()}>
            {t('sections.apiUrl.browse.retry')}
          </Button>
        }
      />
    )
  }

  const book = books[place.book]
  const chapter = book.chapters[place.chapter]
  const go = (next: BiblePlace | null) => {
    if (!next) return
    setPlace(next)
    window.scrollTo(0, 0)
  }
  const step = (direction: -1 | 1) => stepChapter(books, place, direction)

  return (
    <div className="space-y-5" data-testid="browse-bible">
      <div className="flex gap-2">
        <div className="min-w-0 flex-[3]">
          <label htmlFor="browse-bible-book" className="sr-only">
            {t('sections.apiUrl.browse.bible.book')}
          </label>
          <NativeSelect
            id="browse-bible-book"
            value={String(place.book)}
            options={books.map(({ bookCode, bookName }, index) => ({
              value: String(index),
              label: BOOK_NAMES[language][bookCode]?.name ?? bookName,
            }))}
            onChange={(index) => go({ book: Number(index), chapter: 0 })}
            testId="browse-bible-book"
          />
        </div>
        <div className="min-w-0 flex-1">
          <label htmlFor="browse-bible-chapter" className="sr-only">
            {t('sections.apiUrl.browse.bible.chapter')}
          </label>
          <NativeSelect
            id="browse-bible-chapter"
            value={String(place.chapter)}
            options={book.chapters.map(({ chapter }, index) => ({
              value: String(index),
              label: String(chapter),
            }))}
            onChange={(index) => go({ ...place, chapter: Number(index) })}
            testId="browse-bible-chapter"
          />
        </div>
      </div>
      <p className="text-xs text-fg-hint">
        {RADIO_CRESTIN_BIBLES[language].name}
      </p>
      <ol className="space-y-2">
        {chapter.verses.map((verse) => (
          <li key={verse.verse} className="text-lg leading-snug text-fg">
            <sup className="mr-1 text-xs font-medium text-fg-hint">
              {verse.verse}
            </sup>
            {verse.text}
          </li>
        ))}
      </ol>
      <div className="flex justify-between gap-2">
        <Button
          variant="outline"
          size="lg"
          disabled={!step(-1)}
          onClick={() => go(step(-1))}
          aria-label={t('sections.apiUrl.browse.bible.previous')}
        >
          <ChevronLeft strokeWidth={1.5} className="h-4 w-4" />
        </Button>
        <Button
          variant="outline"
          size="lg"
          disabled={!step(1)}
          onClick={() => go(step(1))}
          aria-label={t('sections.apiUrl.browse.bible.next')}
          data-testid="browse-bible-next"
        >
          <ChevronRight strokeWidth={1.5} className="h-4 w-4" />
        </Button>
      </div>
    </div>
  )
}
