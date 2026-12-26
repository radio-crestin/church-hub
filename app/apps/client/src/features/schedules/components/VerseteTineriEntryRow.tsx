import { useSortable } from '@dnd-kit/sortable'
import { CSS } from '@dnd-kit/utilities'
import { AlertCircle, Check, GripVertical, Trash2 } from 'lucide-react'
import { useEffect, useRef, useState } from 'react'
import { useTranslation } from 'react-i18next'

import {
  useBooks,
  useChapters,
  useDefaultBibleTranslation,
} from '~/features/bible/hooks'
import {
  type ParsedPassageRange,
  parsePassageRange,
} from '~/features/bible/utils/parsePassageRange'

export interface LocalVerseteTineriEntry {
  id: string | number
  personName: string
  referenceInput: string
  parsedResult: ParsedPassageRange | null
  sortOrder: number
}

interface VerseteTineriEntryRowProps {
  entry: LocalVerseteTineriEntry
  index: number
  /** Puts the cursor in the name, for a reading just added. */
  autoFocus?: boolean
  onPersonNameChange: (personName: string) => void
  onReferenceChange: (
    referenceInput: string,
    parsed: ParsedPassageRange | null,
  ) => void
  onDelete: () => void
}

export function VerseteTineriEntryRow({
  entry,
  index,
  autoFocus = false,
  onPersonNameChange,
  onReferenceChange,
  onDelete,
}: VerseteTineriEntryRowProps) {
  const { t } = useTranslation('schedules')
  const {
    attributes,
    listeners,
    setNodeRef,
    transform,
    transition,
    isDragging,
  } = useSortable({ id: entry.id })

  const style = {
    transform: CSS.Transform.toString(transform),
    transition,
  }

  // Get default translation and books for parsing
  const { translation: selectedTranslation } = useDefaultBibleTranslation()
  const { data: books = [] } = useBooks(selectedTranslation?.id ?? 0)

  // Local reference input for immediate feedback
  const [localReference, setLocalReference] = useState(entry.referenceInput)

  // Track the matched book for fetching chapters
  const [matchedBookId, setMatchedBookId] = useState<number | undefined>(
    undefined,
  )

  // Fetch chapters for the matched book (for verse validation)
  const { data: chapters } = useChapters(matchedBookId)

  // Use ref to avoid re-running effect when callback changes
  const onReferenceChangeRef = useRef(onReferenceChange)
  onReferenceChangeRef.current = onReferenceChange

  // Debounced parsing with verse validation
  useEffect(() => {
    const timeout = setTimeout(() => {
      if (!localReference.trim()) {
        onReferenceChangeRef.current(localReference, null)
        setMatchedBookId(undefined)
        return
      }

      if (books.length === 0) return

      // Normalize input: allow "Ioan 3 16" to be parsed as "Ioan 3:16"
      // Replace space between consecutive numbers with a colon
      const normalizedInput = localReference.replace(/(\d+)\s+(\d+)/g, '$1:$2')

      // Parse with chapters for full validation (including verse numbers)
      const result = parsePassageRange({
        input: normalizedInput,
        books,
        chapters: chapters && chapters.length > 0 ? chapters : undefined,
      })

      // Update matched book ID to trigger chapters fetch for next validation
      if (result.matchedBook) {
        setMatchedBookId(result.matchedBook.id)
      } else {
        setMatchedBookId(undefined)
      }

      onReferenceChangeRef.current(localReference, result)
    }, 300)

    return () => clearTimeout(timeout)
  }, [localReference, books, chapters, entry.id])

  const isValid = entry.parsedResult?.status === 'valid'
  const hasError = entry.parsedResult && entry.parsedResult.status !== 'valid'

  return (
    <div
      ref={setNodeRef}
      style={style}
      className={`flex items-start gap-2 p-3 bg-panel border border-line rounded-lg ${
        isDragging ? 'opacity-50 shadow-lg' : ''
      }`}
    >
      {/* Drag handle */}
      <button
        type="button"
        aria-label={t('common:buttons.reorder')}
        {...attributes}
        {...listeners}
        className="cursor-grab active:cursor-grabbing p-1 mt-1.5 hover:bg-hover rounded transition-colors flex-shrink-0"
      >
        <GripVertical className="w-4 h-4 text-fg-hint" strokeWidth={1.5} />
      </button>

      {/* Entry number */}
      <span className="text-sm font-medium text-fg-hint mt-2 flex-shrink-0 w-6">
        {index + 1}.
      </span>

      {/* Form fields */}
      <div className="flex-1 space-y-2">
        {/* Person name */}
        <input
          type="text"
          value={entry.personName}
          autoFocus={autoFocus}
          onChange={(e) => onPersonNameChange(e.target.value)}
          placeholder={t('verseteTineri.personNamePlaceholder')}
          className="w-full px-3 py-1.5 text-sm border border-line rounded bg-panel text-fg focus:outline-none focus:ring-1 focus:ring-inset focus:ring-focus"
        />

        {/* Bible reference */}
        <div className="space-y-1">
          <input
            type="text"
            value={localReference}
            onChange={(e) => setLocalReference(e.target.value)}
            placeholder={t('biblePassage.referencePlaceholder')}
            className={`w-full px-3 py-1.5 text-sm border rounded-[10px] bg-field text-fg focus:outline-none focus:ring-1 focus:ring-inset ${
              hasError
                ? 'border-live focus:ring-live'
                : 'border-transparent focus:ring-focus'
            }`}
          />

          {/* Validation feedback */}
          {entry.parsedResult && (
            <div className="flex items-center gap-1 text-xs">
              {isValid ? (
                <>
                  <Check size={12} className="text-fg-label" strokeWidth={2} />
                  <span className="text-fg-label">
                    {entry.parsedResult.formattedReference}
                  </span>
                </>
              ) : (
                <>
                  <AlertCircle
                    size={12}
                    className="text-live"
                    strokeWidth={2}
                  />
                  <span className="text-live">
                    {t(entry.parsedResult.errorKey!)}
                  </span>
                </>
              )}
            </div>
          )}
        </div>
      </div>

      {/* Delete button */}
      <button
        type="button"
        onClick={onDelete}
        className="p-1.5 mt-1 hover:bg-hover rounded transition-colors flex-shrink-0"
        aria-label={t('verseteTineri.removeEntry')}
      >
        <Trash2
          className="w-4 h-4 text-fg-hint hover:text-live"
          strokeWidth={1.5}
        />
      </button>
    </div>
  )
}
