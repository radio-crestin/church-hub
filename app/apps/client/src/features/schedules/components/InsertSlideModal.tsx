import TextAlign from '@tiptap/extension-text-align'
import { EditorContent, useEditor } from '@tiptap/react'
import StarterKit from '@tiptap/starter-kit'
import { FileText, Loader2, Megaphone, Plus, Save, X } from 'lucide-react'
import { useLayoutEffect, useRef, useState } from 'react'
import { useTranslation } from 'react-i18next'

import { useDefaultBibleTranslation } from '~/features/bible'
import { useEffectOnChange } from '~/hooks/useEffectOnChange'
import { KeyboardShortcutBadge } from '~/ui/kbd'
import { useToast } from '~/ui/toast'
import { isTouchScreen } from '~/utils/isTouchScreen'
import {
  type LocalVerseteTineriEntry,
  VerseteTineriEditor,
} from './VerseteTineriEditor'
import { useAddItemToSchedule, useUpdateScheduleSlide } from '../hooks'
import { CountPicker } from '../media-items/CountPicker'
import { setScheduleItemConfig } from '../media-items/service/scheduleItemsApi'
import type { ItemConfig, VerseteItemConfig } from '../media-items/types'
import type { SlideTemplate } from '../types'
import { newReadingEntry } from '../utils/newReadingEntry'
import { passageRangeToReadingFields } from '../utils/passageRangeToReadingFields'

interface EditingItem {
  id: number
  slideType: SlideTemplate | null
  slideContent: string | null
  /** A Versete Biblice slide's settings: how many of its passages it shows. */
  itemConfig?: ItemConfig | null
  verseteTineriEntries?: Array<{
    id: number
    personName: string
    reference: string
    bookCode: string
    bookName: string
    startChapter: number
    startVerse: number
    endChapter: number
    endVerse: number
    sortOrder: number
  }>
}

export interface InsertSlideModalProps {
  isOpen: boolean
  /** Dismissed without saving (Cancel, ×, Escape, the backdrop). */
  onClose: () => void
  scheduleId: number
  /** For insert mode: ID of the item to insert after. If not provided, append to end. */
  afterItemId?: number
  /** For edit mode: the item being edited */
  editingItem?: EditingItem | null
  /** Pre-select a template when opening */
  initialTemplate?: SlideTemplate
  /** Saved: the slide is in the presentation and the modal is done. */
  onSaved: () => void
}

const TEMPLATES: { type: SlideTemplate; icon: typeof Megaphone }[] = [
  { type: 'announcement', icon: Megaphone },
  { type: 'versete_tineri', icon: FileText },
]

export function InsertSlideModal({
  isOpen,
  onClose,
  scheduleId,
  afterItemId,
  editingItem,
  initialTemplate,
  onSaved,
}: InsertSlideModalProps) {
  const { t } = useTranslation('schedules')
  const { showToast } = useToast()
  const dialogRef = useRef<HTMLDialogElement>(null)
  const mouseDownTargetRef = useRef<EventTarget | null>(null)
  const addItemMutation = useAddItemToSchedule()
  const updateMutation = useUpdateScheduleSlide()

  // Get default translation for versete tineri
  const { translation: defaultTranslation } = useDefaultBibleTranslation()

  const isEditMode = !!editingItem

  const [selectedTemplate, setSelectedTemplate] =
    useState<SlideTemplate>('announcement')
  const [content, setContent] = useState(editingItem?.slideContent ?? '')
  // How many of the passages it shows: null = all, in order.
  const [pickCount, setPickCount] = useState<number | null>(null)

  // Versete Tineri state
  const [verseteTineriEntries, setVerseteTineriEntries] = useState<
    LocalVerseteTineriEntry[]
  >([])

  // The text is what it is for; on a phone the keyboard would hide it.
  const startsInText =
    (editingItem?.slideType ?? initialTemplate) !== 'versete_tineri' &&
    !isTouchScreen()

  const editor = useEditor({
    extensions: [
      StarterKit.configure({
        heading: {
          levels: [1, 2],
        },
      }),
      TextAlign.configure({
        types: ['heading', 'paragraph'],
      }),
    ],
    // Mounted on each opening (InsertSlideModalWhenOpen): it starts with
    // the slide it edits, before its view exists to take commands. Its page
    // back after another one, it is made again: with what was written in it.
    content,
    autofocus: startsInText && 'end',
    onUpdate: ({ editor }) => {
      setContent(editor.getHTML())
    },
    editorProps: {
      attributes: {
        class:
          'min-h-[150px] p-4 focus:outline-none bg-panel prose prose-sm dark:prose-invert max-w-none',
        autocorrect: 'off',
        autocapitalize: 'off',
        spellcheck: 'false',
      },
    },
  })

  // Dialog open/close handling - only initialize when modal opens (not on every editingItem reference change)
  useLayoutEffect(() => {
    if (isOpen) {
      dialogRef.current?.showModal()
      // Until its text can be typed in: else its X, being the first, has the
      // keyboard, and an Enter still held would shut it.
      if (startsInText) dialogRef.current?.focus()
    } else {
      dialogRef.current?.close()
    }
  }, [isOpen])

  // The editor's own autofocus comes a frame later, and is lost when the
  // dialog isn't open by then.
  useLayoutEffect(() => {
    if (startsInText && editor && !editor.isDestroyed) editor.view.focus()
  }, [editor])

  // Filled in when it opens
  useEffectOnChange(() => {
    if (!isOpen) return
    // Load editing item data or reset state
    if (editingItem) {
      setSelectedTemplate(editingItem.slideType ?? 'announcement')
      setContent(editingItem.slideContent ?? '')
      setPickCount(
        (editingItem.itemConfig as VerseteItemConfig | null)?.count ?? null,
      )

      // Load versete tineri entries if editing a versete_tineri slide
      if (
        editingItem.slideType === 'versete_tineri' &&
        editingItem.verseteTineriEntries
      ) {
        const localEntries: LocalVerseteTineriEntry[] =
          editingItem.verseteTineriEntries.map((entry) => ({
            id: entry.id,
            personName: entry.personName,
            referenceInput: entry.reference,
            parsedResult: {
              status: 'valid' as const,
              bookCode: entry.bookCode,
              bookName: entry.bookName,
              startChapter: entry.startChapter,
              startVerse: entry.startVerse,
              endChapter: entry.endChapter,
              endVerse: entry.endVerse,
            },
            sortOrder: entry.sortOrder,
          }))
        setVerseteTineriEntries(localEntries)
      } else {
        setVerseteTineriEntries([])
      }
    } else {
      setSelectedTemplate(initialTemplate ?? 'announcement')
      setPickCount(null)
      setContent('')
      // Bible verses open with a reading ready to type in.
      setVerseteTineriEntries(
        initialTemplate === 'versete_tineri' ? [newReadingEntry(0)] : [],
      )
    }
  }, [isOpen])

  /** A slide showing some of its passages at random says how many. */
  const savePickCount = async (itemId: number) => {
    const before =
      (editingItem?.itemConfig as VerseteItemConfig | null)?.count ?? null
    if (pickCount === before) return
    await setScheduleItemConfig(scheduleId, itemId, { count: pickCount })
  }

  const handleSave = async () => {
    // Handle Versete Tineri template
    if (selectedTemplate === 'versete_tineri') {
      // Validate entries
      // The reader's name is optional: a reading is its reference.
      const validEntries = verseteTineriEntries.filter(
        (entry) => entry.parsedResult?.status === 'valid',
      )

      if (validEntries.length === 0) {
        showToast(t('verseteTineri.errorNoValidEntries'), 'error')
        return
      }

      if (!defaultTranslation) {
        showToast(t('verseteTineri.errorNoTranslation'), 'error')
        return
      }

      // Convert entries to structured format
      const structuredEntries = validEntries.map((entry) => ({
        personName: entry.personName.trim(),
        translationId: defaultTranslation.id,
        ...passageRangeToReadingFields(entry.parsedResult!),
      }))

      if (isEditMode && editingItem) {
        const result = await updateMutation.mutateAsync({
          scheduleId,
          itemId: editingItem.id,
          input: {
            slideType: 'versete_tineri',
            verseteTineriEntries: structuredEntries,
          },
        })

        if (result.success) {
          await savePickCount(editingItem.id)
          showToast(t('messages.slideUpdated'), 'success')
          onSaved()
        } else {
          showToast(t('messages.error'), 'error')
        }
      } else {
        const result = await addItemMutation.mutateAsync({
          scheduleId,
          input: {
            slideType: 'versete_tineri',
            verseteTineriEntries: structuredEntries,
            afterItemId,
          },
        })

        if (result.success && result.data) {
          await savePickCount(result.data.id)
          showToast(t('messages.slideInserted'), 'success')
          onSaved()
        } else {
          showToast(t('messages.error'), 'error')
        }
      }
      return
    }

    // Handle announcement template
    if (!content.trim()) {
      showToast(t('insertSlide.errorEmpty'), 'error')
      return
    }

    if (isEditMode && editingItem) {
      // Update existing slide
      const result = await updateMutation.mutateAsync({
        scheduleId,
        itemId: editingItem.id,
        input: {
          slideType: selectedTemplate,
          slideContent: content,
        },
      })

      if (result.success) {
        showToast(t('messages.slideUpdated'), 'success')
        onSaved()
      } else {
        showToast(t('messages.error'), 'error')
      }
    } else {
      // Insert new slide
      const result = await addItemMutation.mutateAsync({
        scheduleId,
        input: {
          slideType: selectedTemplate,
          slideContent: content,
          afterItemId,
        },
      })

      if (result.success) {
        showToast(t('messages.slideInserted'), 'success')
        onSaved()
      } else {
        showToast(t('messages.error'), 'error')
      }
    }
  }

  const handleClose = () => {
    if (!addItemMutation.isPending && !updateMutation.isPending) {
      onClose()
    }
  }

  const isPending = addItemMutation.isPending || updateMutation.isPending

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

  return (
    <dialog
      ref={dialogRef}
      tabIndex={-1}
      data-testid="insert-slide-modal"
      onCancel={handleClose}
      // Before the editor, where Ctrl+Enter breaks the line.
      onKeyDownCapture={(event) => {
        if (event.key !== 'Enter' || !(event.ctrlKey || event.metaKey)) return
        event.preventDefault()
        event.stopPropagation()
        if (!isPending && !event.repeat) void handleSave()
      }}
      onMouseDown={handleBackdropMouseDown}
      onClick={handleBackdropClick}
      className="fixed inset-0 m-auto w-full max-w-xl p-0 rounded-xl border border-line bg-panel shadow-popover outline-none backdrop:bg-black/50"
    >
      <div className="flex flex-col max-h-[80vh]">
        {/* Header */}
        <div className="flex items-center justify-between p-4 border-b border-line">
          <h2 className="text-base font-semibold text-fg">
            {isEditMode
              ? t('insertSlide.editTitle')
              : initialTemplate
                ? t(`slideTemplates.${initialTemplate}`)
                : t('insertSlide.title')}
          </h2>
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
          {/* Template Selector - only show when inserting new slide without initial template */}
          {!isEditMode && !initialTemplate && (
            <div>
              <label className="block text-sm font-medium text-fg-body mb-2">
                {t('insertSlide.selectTemplate')}
              </label>
              <div className="flex gap-2">
                {TEMPLATES.map(({ type, icon: Icon }) => (
                  <button
                    key={type}
                    type="button"
                    onClick={() => setSelectedTemplate(type)}
                    className={`flex-1 flex items-center justify-center gap-2 px-4 py-3 rounded-lg border transition-colors ${
                      selectedTemplate === type
                        ? 'border-line-strong bg-selected text-fg'
                        : 'border-line text-fg-body hover:bg-hover'
                    }`}
                  >
                    <Icon size={18} />
                    <span className="text-sm font-medium">
                      {t(`slideTemplates.${type}`)}
                    </span>
                  </button>
                ))}
              </div>
            </div>
          )}

          {/* Content Editor - Show VerseteTineriEditor for versete_tineri template */}
          {selectedTemplate === 'versete_tineri' ? (
            <div className="space-y-4">
              <VerseteTineriEditor
                entries={verseteTineriEntries}
                onEntriesChange={setVerseteTineriEntries}
              />
              <CountPicker
                testId="versete-pick-count"
                count={pickCount}
                onChange={setPickCount}
                allowAll
              />
            </div>
          ) : (
            <div>
              <label className="block text-sm font-medium text-fg-body mb-2">
                {t('insertSlide.content')}
              </label>
              {/* Toolbar */}
              <div className="flex items-center gap-1 p-2 bg-app rounded-t-lg border border-b-0 border-line">
                <button
                  type="button"
                  onClick={() => editor?.chain().focus().toggleBold().run()}
                  aria-label={t('deckEditor.design.bold')}
                  className={`px-2 py-1 rounded text-sm font-bold ${
                    editor?.isActive('bold')
                      ? 'bg-selected text-fg'
                      : 'text-fg-label hover:bg-selected'
                  }`}
                >
                  B
                </button>
                <button
                  type="button"
                  onClick={() => editor?.chain().focus().toggleItalic().run()}
                  aria-label={t('deckEditor.design.italic')}
                  className={`px-2 py-1 rounded text-sm italic ${
                    editor?.isActive('italic')
                      ? 'bg-selected text-fg'
                      : 'text-fg-label hover:bg-selected'
                  }`}
                >
                  I
                </button>
                <div className="w-px h-5 bg-line-strong mx-1" />
                <button
                  type="button"
                  onClick={() =>
                    editor?.chain().focus().toggleHeading({ level: 1 }).run()
                  }
                  data-tooltip={t('insertSlide.largeHeading')}
                  className={`px-2 py-1 rounded text-sm ${
                    editor?.isActive('heading', { level: 1 })
                      ? 'bg-selected text-fg'
                      : 'text-fg-label hover:bg-selected'
                  }`}
                >
                  H1
                </button>
                <button
                  type="button"
                  onClick={() =>
                    editor?.chain().focus().toggleHeading({ level: 2 }).run()
                  }
                  data-tooltip={t('insertSlide.smallHeading')}
                  className={`px-2 py-1 rounded text-sm ${
                    editor?.isActive('heading', { level: 2 })
                      ? 'bg-selected text-fg'
                      : 'text-fg-label hover:bg-selected'
                  }`}
                >
                  H2
                </button>
              </div>
              <div
                className="border border-line rounded-b-lg overflow-hidden"
                // The editor keeps Escape from the dialog. It leads back out
                // until something is written, which it never throws away.
                onKeyDown={(event) => {
                  const isWritten =
                    !editor?.isEmpty &&
                    content !== (editingItem?.slideContent ?? '')
                  if (event.key === 'Escape' && !isWritten) handleClose()
                }}
              >
                <EditorContent
                  editor={editor}
                  data-testid="insert-slide-content"
                />
              </div>
            </div>
          )}
        </div>

        {/* Footer */}
        <div className="flex items-center justify-end gap-3 p-4 border-t border-line">
          <button
            type="button"
            onClick={handleClose}
            disabled={isPending}
            className="flex items-center gap-2 h-9 px-3.5 text-sm font-medium text-fg bg-field hover:bg-hover rounded-lg disabled:opacity-50 transition-colors"
          >
            <X size={16} strokeWidth={1.5} />
            {t('actions.cancel')}
          </button>
          <button
            type="button"
            onClick={handleSave}
            data-testid="insert-slide-save"
            disabled={
              isPending ||
              (selectedTemplate === 'versete_tineri'
                ? verseteTineriEntries.length === 0
                : !content.trim())
            }
            className="flex items-center gap-2 h-9 px-3.5 text-sm font-medium bg-primary text-white rounded-lg hover:bg-primary/90 disabled:opacity-50 transition-colors"
          >
            {isPending ? (
              <Loader2 size={16} className="animate-spin" strokeWidth={1.5} />
            ) : isEditMode ? (
              <Save size={16} strokeWidth={1.5} />
            ) : (
              <Plus size={16} strokeWidth={1.5} />
            )}
            {isEditMode ? t('insertSlide.save') : t('insertSlide.insert')}
            <span aria-hidden className="contents">
              <KeyboardShortcutBadge
                shortcut="CommandOrControl+Enter"
                className="text-white"
              />
            </span>
          </button>
        </div>
      </div>
    </dialog>
  )
}
