import { useVerses } from '~/features/bible/hooks'
import type { ParsedPassageRange } from '~/features/bible/utils/parsePassageRange'

/** Chapters of a long passage read here; the rest is only told by "…". */
const MOST_CHAPTERS = 3

interface PassagePreviewProps {
  bookId: number
  passage: ParsedPassageRange
}

/** The verses of a passage, to read before it is added. */
export function PassagePreview({ bookId, passage }: PassagePreviewProps) {
  const { startChapter = 1, endChapter = startChapter } = passage
  const count = endChapter - startChapter + 1

  return (
    <div className="space-y-2 text-sm leading-relaxed text-fg-body">
      {Array.from({ length: Math.min(count, MOST_CHAPTERS) }, (_, i) => (
        <ChapterVerses
          key={startChapter + i}
          bookId={bookId}
          chapter={startChapter + i}
          passage={passage}
        />
      ))}
      {count > MOST_CHAPTERS && <p>…</p>}
    </div>
  )
}

function ChapterVerses({
  bookId,
  chapter,
  passage,
}: PassagePreviewProps & { chapter: number }) {
  const { data: verses = [] } = useVerses(bookId, chapter)
  return verses
    .filter(({ verse }) => isRead(passage, chapter, verse))
    .map(({ id, verse, text }) => (
      <p key={id} data-testid="add-item-verse">
        <span className="pr-1.5 text-xs font-medium text-fg-hint">{verse}</span>
        {text}
      </p>
    ))
}

function isRead(passage: ParsedPassageRange, chapter: number, verse: number) {
  const { startChapter, startVerse, endChapter, endVerse, verseSegments } =
    passage
  if (verseSegments) {
    return verseSegments.some(
      (run) => verse >= run.startVerse && verse <= run.endVerse,
    )
  }
  return (
    (chapter !== startChapter || verse >= (startVerse ?? 1)) &&
    (chapter !== endChapter || verse <= (endVerse ?? verse))
  )
}
