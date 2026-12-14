import { Loader2 } from 'lucide-react'

import type { BibleChapter } from '../types'

interface ChaptersGridProps {
  chapters: BibleChapter[]
  isLoading: boolean
  onSelectChapter: (chapter: number) => void
}

/** The book's chapters; its name is the page's title, its way back in the page's bar. */
export function ChaptersGrid({
  chapters,
  isLoading,
  onSelectChapter,
}: ChaptersGridProps) {
  if (isLoading) {
    return (
      <div className="flex items-center justify-center py-12">
        <Loader2 className="w-6 h-6 animate-spin text-fg" />
      </div>
    )
  }

  return (
    <div>
      <div className="grid grid-cols-6 gap-1.5">
        {chapters.map((chapter) => (
          <button
            key={chapter.chapter}
            type="button"
            onClick={() => onSelectChapter(chapter.chapter)}
            className="aspect-square flex items-center justify-center text-sm font-medium text-fg-body bg-field hover:bg-hover rounded-md transition-colors"
          >
            {chapter.chapter}
          </button>
        ))}
      </div>
    </div>
  )
}
