import { AlertCircle, Book, Check, Loader2, Save, X } from 'lucide-react'
import { useEffect, useRef, useState } from 'react'
import { useTranslation } from 'react-i18next'

import {
  type ParsedPassageRange,
  parsePassageRange,
  useBooks,
  useChapters,
  useDefaultBibleTranslation,
} from '~/features/bible'
import { useToast } from '~/ui/toast'
import { useAddItemToSchedule, useUpdateScheduleSlide } from '../hooks'
import { passageRangeToReadingFields } from '../utils/passageRangeToReadingFields'

interface EditingBiblePassage {
  id: number
  biblePassageReference: string | null
}

/** A passage chosen in the picker, in the default translation. */
export interface PickedPassage {
  translationId: number
  bookCode: string
  bookName: string
  startChapter: number
  startVerse: number
  endChapter: number
  endVerse: number
}

interface BiblePassagePickerModalProps {
  isOpen: boolean
  onClose: () => void
  scheduleId: number
  afterItemId?: number
  /** For edit mode: the item being edited */
  editingItem?: EditingBiblePassage | null
  onSaved?: () => void
  /**
   * Set: the chosen passage goes here instead of into the program (a
   * proposed change); the modal closes once it is called.
   */
  onPick?: (passage: PickedPassage) => void
}

export function BiblePassagePickerModal({
  isOpen,
  onClose,
  scheduleId,
  afterItemId,
  editingItem,
  onSaved,
  onPick,
}: BiblePassagePickerModalProps) {
  const { t } = useTranslation('schedules')
  const { showToast } = useToast()
  const dialogRef = useRef<HTMLDialogElement>(null)
  const mouseDownTargetRef = useRef<EventTarget | null>(null)
  const inputRef = useRef<HTMLInputElement>(null)
  const wasOpenRef = useRef(false)
  const addItemMutation = useAddItemToSchedule()
  const updateMutation = useUpdateScheduleSlide()

  const isEditMode = !!editingItem

  // Selection state
  const [referenceInput, setReferenceInput] = useState('')
  const [parsedResult, setParsedResult] = useState<ParsedPassageRange | null>(
    null,
  )

  // Fetch data - use default translation from settings
  const { translation: selectedTranslation } = useDefaultBibleTranslation()
  const { data: books = [] } = useBooks(selectedTranslation?.id ?? 0)

  // Track matched book for fetching chapters
  const [matchedBookId, setMatchedBookId] = useState<number | undefined>(
    undefined,
  )

  // Fetch chapters for verse validation
  const { data: chapters } = useChapters(matchedBookId)

  // Debounced parsing with verse validation
  useEffect(() => {
    const timeout = setTimeout(() => {
      if (!referenceInput.trim()) {
        setParsedResult(null)
        setMatchedBookId(undefined)
        return
      }

      if (books.length === 0) return

      // Parse with chapters for full validation (including verse numbers)
      const result = parsePassageRange({
        input: referenceInput,
        books,
        chapters: chapters && chapters.length > 0 ? chapters : undefined,
      })

      // Update matched book ID to trigger chapters fetch
      if (result.matchedBook) {
        setMatchedBookId(result.matchedBook.id)
      }

      setParsedResult(result)
    }, 300)

    return () => clearTimeout(timeout)
  }, [referenceInput, books, chapters])

  // Dialog open/close handling - only initialize when modal opens (not on every editingItem reference change)
  useEffect(() => {
    if (isOpen && !wasOpenRef.current) {
      // Modal just opened - initialize state
      wasOpenRef.current = true
      dialogRef.current?.showModal()

      // Load editing item data or reset state
      if (editingItem?.biblePassageReference) {
        // Strip translation suffix (e.g., "Ioan 4:5-83 - VDCC" -> "Ioan 4:5-83")
        const referenceWithoutSuffix =
          editingItem.biblePassageReference.replace(/\s+-\s+[A-Za-z0-9]+$/, '')
        setReferenceInput(referenceWithoutSuffix)
      } else {
        setReferenceInput('')
      }
      setParsedResult(null)
      setMatchedBookId(undefined)
      // Focus input after modal opens
      setTimeout(() => inputRef.current?.focus(), 100)
    } else if (!isOpen && wasOpenRef.current) {
      // Modal just closed
      wasOpenRef.current = false
      dialogRef.current?.close()
    }
  }, [isOpen, editingItem])

  const isPending = addItemMutation.isPending || updateMutation.isPending

  const handleClose = () => {
    if (!isPending) {
      onClose()
    }
  }

  const handleBackdropMouseDown = (e: React.MouseEvent<HTMLDialogElement>) => {
    mouseDownTargetRef.current = e.target
  }

  const handleBackdropClick = (e: React.MouseEvent<HTMLDialogElement>) => {
    if (
      e.target === dialogRef.current &&
      mouseDownTargetRef.current === dialogRef.current
    ) {
      handleClose()
    }
  }

  const handleSave = async () => {
    if (!parsedResult || parsedResult.status !== 'valid') {
      return
    }

    if (!selectedTranslation) {
      showToast(t('messages.error'), 'error')
      return
    }

    const biblePassageData = {
      translationId: selectedTranslation.id,
      translationAbbreviation: selectedTranslation.abbreviation,
      ...passageRangeToReadingFields(parsedResult),
    }

    if (onPick) {
      onPick(biblePassageData)
      onClose()
      return
    }

    if (isEditMode && editingItem) {
      // Update existing Bible passage
      const result = await updateMutation.mutateAsync({
        scheduleId,
        itemId: editingItem.id,
        input: {
          biblePassage: biblePassageData,
        },
      })

      if (result.success) {
        showToast(t('messages.biblePassageUpdated'), 'success')
        onSaved?.()
        onClose()
      } else {
        showToast(t('messages.error'), 'error')
      }
    } else {
      // Add new Bible passage
      const result = await addItemMutation.mutateAsync({
        scheduleId,
        input: {
          biblePassage: biblePassageData,
          afterItemId,
        },
      })

      if (result.success) {
        showToast(t('messages.biblePassageInserted'), 'success')
        onSaved?.()
        onClose()
      } else {
        showToast(t('messages.error'), 'error')
      }
    }
  }

  const handleKeyDown = (e: React.KeyboardEvent<HTMLInputElement>) => {
    if (e.key === 'Enter' && parsedResult?.status === 'valid') {
      handleSave()
    }
  }

  const isValid = parsedResult?.status === 'valid'

  return (
    <dialog
      ref={dialogRef}
      onCancel={handleClose}
      onMouseDown={handleBackdropMouseDown}
      onClick={handleBackdropClick}
      className="fixed inset-0 m-auto w-full max-w-lg p-0 rounded-lg bg-panel backdrop:bg-black/50"
    >
      <div className="flex flex-col max-h-[80vh]">
        {/* Header */}
        <div className="flex items-center justify-between p-4 border-b border-line">
          <div className="flex items-center gap-2">
            <Book size={20} className="text-fg-label" strokeWidth={1.5} />
            <h2 className="text-base font-semibold text-fg">
              {isEditMode
                ? t('biblePassage.editTitle')
                : t('biblePassage.title')}
            </h2>
          </div>
          <button
            aria-label={t('common:buttons.close')}
            type="button"
            onClick={handleClose}
            disabled={isPending}
            className="p-1 rounded hover:bg-hover disabled:opacity-50"
          >
            <X size={20} className="text-fg-hint" strokeWidth={1.5} />
          </button>
        </div>

        {/* Content */}
        <div className="flex-1 overflow-y-auto p-4 space-y-4">
          {/* Reference Input */}
          <div>
            <label className="block text-sm font-medium text-fg-body mb-1">
              {t('biblePassage.reference')}
            </label>
            <input
              ref={inputRef}
              type="text"
              value={referenceInput}
              onChange={(e) => setReferenceInput(e.target.value)}
              onKeyDown={handleKeyDown}
              placeholder={t('biblePassage.referencePlaceholder')}
              className="w-full px-3 py-2 bg-field border border-transparent rounded-[10px] text-fg focus:outline-none focus:ring-1 focus:ring-inset focus:ring-focus"
            />
            <p className="mt-1 text-xs text-fg-hint">
              {t('biblePassage.referenceHint')}
            </p>
          </div>

          {/* Validation Feedback */}
          {parsedResult && (
            <div
              className={`p-3 rounded-lg border ${
                isValid ? 'border-line' : 'bg-danger-tint border-danger/30'
              }`}
            >
              {isValid ? (
                <div className="flex items-center justify-between">
                  <span className="font-medium text-fg-label">
                    {parsedResult.formattedReference}
                  </span>
                  <span className="flex items-center gap-1 text-sm text-fg-label">
                    <Check size={16} strokeWidth={1.5} />
                    {t('biblePassage.valid')}
                  </span>
                </div>
              ) : (
                <div className="flex items-center gap-2 text-danger">
                  <AlertCircle size={16} strokeWidth={1.5} />
                  <span>{t(parsedResult.errorKey!)}</span>
                </div>
              )}
            </div>
          )}
        </div>

        {/* Footer */}
        <div className="flex items-center justify-end gap-3 p-4 border-t border-line">
          <button
            type="button"
            onClick={handleClose}
            disabled={isPending}
            className="h-9 px-3.5 text-sm font-medium text-fg-body hover:bg-hover rounded-lg disabled:opacity-50"
          >
            {t('actions.cancel')}
          </button>
          <button
            type="button"
            onClick={handleSave}
            disabled={isPending || !isValid}
            className="inline-flex items-center gap-2 h-9 px-3.5 text-sm font-medium bg-primary text-white rounded-lg hover:bg-primary/90 disabled:opacity-50"
          >
            {isPending ? (
              <Loader2 size={18} className="animate-spin" />
            ) : isEditMode ? (
              <Save size={18} />
            ) : null}
            {isEditMode ? t('biblePassage.save') : t('biblePassage.add')}
          </button>
        </div>
      </div>
    </dialog>
  )
}
