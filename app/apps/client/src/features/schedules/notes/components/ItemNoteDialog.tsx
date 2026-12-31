import { Loader2, MonitorOff, StickyNote, X } from 'lucide-react'
import {
  forwardRef,
  useEffect,
  useId,
  useImperativeHandle,
  useRef,
  useState,
} from 'react'
import { useTranslation } from 'react-i18next'

import { useToast } from '~/ui/toast'
import { useAddItemToSchedule } from '../../hooks/useAddItemToSchedule'
import { useMediaItemText } from '../../media-items/hooks/useMediaItemText'
import type { ScheduleItem } from '../../types'
import { scheduleItemShortTitle } from '../../utils/scheduleItemShortTitle'
import { useSetScheduleItemNote } from '../hooks/useSetScheduleItemNote'
import { blankScreenText } from '../utils/blankScreenText'
import { isBlankScreen } from '../utils/isBlankScreen'

/** The server's limit (toNote). */
const MAX_LENGTH = 5000

export interface ItemNoteDialogHandle {
  /** Opens an entry's note, or a blank screen's text. */
  edit: (item: ScheduleItem) => void
  /** Opens a new blank screen, added after `afterItemId` or at the end. */
  addBlankScreen: (afterItemId?: number) => void
}

interface ItemNoteDialogProps {
  scheduleId: number
  /** Called once it is saved or added. */
  onChanged?: () => void
  /** Adding a blank screen was cancelled: the host can reopen its add menu. */
  onAddCancelled?: () => void
}

type Open =
  | { mode: 'edit'; item: ScheduleItem }
  | { mode: 'add'; afterItemId?: number }

/**
 * Where an entry's note is written, and a blank screen's text: a window, or a
 * sheet over a phone's keyboard.
 */
export const ItemNoteDialog = forwardRef<
  ItemNoteDialogHandle,
  ItemNoteDialogProps
>(function ItemNoteDialog({ scheduleId, onChanged, onAddCancelled }, ref) {
  const [open, setOpen] = useState<Open | null>(null)

  useImperativeHandle(
    ref,
    () => ({
      edit: (item) => setOpen({ mode: 'edit', item }),
      addBlankScreen: (afterItemId) => setOpen({ mode: 'add', afterItemId }),
    }),
    [],
  )

  if (!open) return null
  return (
    <NoteForm
      scheduleId={scheduleId}
      open={open}
      onClose={(isSaved) => {
        setOpen(null)
        if (isSaved) onChanged?.()
        else if (open.mode === 'add') onAddCancelled?.()
      }}
    />
  )
})

interface NoteFormProps {
  scheduleId: number
  open: Open
  onClose: (isSaved: boolean) => void
}

function NoteForm({ scheduleId, open, onClose }: NoteFormProps) {
  const { t } = useTranslation('schedules')
  const { showToast } = useToast()
  const dialogRef = useRef<HTMLDialogElement>(null)
  const fieldRef = useRef<HTMLTextAreaElement>(null)
  const pressedOn = useRef<EventTarget | null>(null)
  const titleId = useId()
  const hintId = useId()
  const setNote = useSetScheduleItemNote()
  const addItem = useAddItemToSchedule()
  const isPending = setNote.isPending || addItem.isPending

  const item = open.mode === 'edit' ? open.item : null
  const [text, setText] = useState(item?.note ?? '')
  const isBlank = !item || isBlankScreen(item)
  const Icon = isBlank ? MonitorOff : StickyNote

  useEffect(() => {
    dialogRef.current?.showModal()
    const field = fieldRef.current
    field?.focus()
    field?.setSelectionRange(field.value.length, field.value.length)
  }, [])

  const save = async (event: React.FormEvent) => {
    event.preventDefault()
    if (isPending) return
    try {
      if (item) {
        await setNote.mutateAsync({ scheduleId, itemId: item.id, note: text })
      } else {
        const added = await addItem.mutateAsync({
          scheduleId,
          input: {
            slideType: 'blank',
            note: text,
            afterItemId: open.mode === 'add' ? open.afterItemId : undefined,
          },
        })
        if (!added.success) throw new Error(added.error)
        showToast(
          t('messages.nameAdded', {
            name:
              blankScreenText(text.trim()).title || t('slideTemplates.blank'),
          }),
          'success',
        )
      }
      onClose(true)
    } catch {
      showToast(t('messages.error'), 'error')
    }
  }

  const close = () => {
    if (!isPending) onClose(false)
  }

  return (
    <dialog
      ref={dialogRef}
      aria-labelledby={titleId}
      data-testid="item-note-dialog"
      onCancel={(event) => {
        event.preventDefault()
        close()
      }}
      // A press that starts and ends on the backdrop, not a text selected
      // past the window's edge.
      onPointerDown={(event) => {
        pressedOn.current = event.target
      }}
      onClick={(event) => {
        const dialog = dialogRef.current
        if (event.target === dialog && pressedOn.current === dialog) close()
      }}
      className="fixed inset-0 m-auto w-[min(28rem,calc(100vw-2rem))] rounded-xl border border-line bg-panel p-0 shadow-popover backdrop:bg-black/50 max-sm:top-auto max-sm:bottom-[var(--keyboard-height,0px)] max-sm:mx-0 max-sm:mb-0 max-sm:w-full max-sm:max-w-none max-sm:rounded-b-none"
    >
      <form onSubmit={save}>
        <div className="flex items-center gap-2 border-b border-line py-2 pr-2 pl-4">
          <Icon
            size={18}
            strokeWidth={1.5}
            className="shrink-0 text-fg-label"
            aria-hidden
          />
          <h2
            id={titleId}
            className="min-w-0 flex-1 truncate text-base font-semibold text-fg"
          >
            {item && !isBlank ? (
              <NoteTitle item={item} />
            ) : (
              t('slideTemplates.blank')
            )}
          </h2>
          <button
            type="button"
            onClick={close}
            aria-label={t('modal.cancel')}
            className="flex h-9 w-9 touch:h-11 touch:w-11 shrink-0 items-center justify-center rounded-lg text-fg-label transition-colors hover:bg-hover hover:text-fg"
          >
            <X size={18} strokeWidth={1.5} />
          </button>
        </div>

        <div className="p-4">
          <textarea
            ref={fieldRef}
            value={text}
            rows={4}
            maxLength={MAX_LENGTH}
            aria-labelledby={titleId}
            aria-describedby={hintId}
            placeholder={t(
              isBlank ? 'notes.blankPlaceholder' : 'notes.placeholder',
            )}
            onChange={(event) => setText(event.target.value)}
            onKeyDown={(event) => {
              if (event.key === 'Enter' && (event.ctrlKey || event.metaKey)) {
                void save(event)
              }
            }}
            data-testid="item-note-text"
            className="block w-full resize-none rounded-[10px] bg-field px-3 py-2 text-base text-fg placeholder:text-fg-hint focus:outline-none focus:ring-1 focus:ring-inset focus:ring-focus md:text-sm"
          />
          <p id={hintId} className="mt-2 text-xs leading-5 text-fg-hint">
            {t(isBlank ? 'notes.blankHint' : 'notes.hint')}
          </p>
        </div>

        <div className="flex justify-end gap-2 border-t border-line p-4 max-sm:pb-[max(1rem,var(--bottom-inset))]">
          <button
            type="button"
            onClick={close}
            disabled={isPending}
            className="h-9 touch:h-11 rounded-lg px-3.5 text-sm font-medium text-fg-body transition-colors hover:bg-hover disabled:opacity-50"
          >
            {t('modal.cancel')}
          </button>
          <button
            type="submit"
            disabled={isPending}
            data-testid="item-note-save"
            className="inline-flex h-9 touch:h-11 items-center gap-2 rounded-lg bg-primary px-3.5 text-sm font-medium text-white transition-colors hover:bg-primary/90 disabled:opacity-50"
          >
            {isPending && (
              <Loader2 size={16} strokeWidth={1.5} className="animate-spin" />
            )}
            {t(item ? 'actions.save' : 'notes.add')}
          </button>
        </div>
      </form>
    </dialog>
  )
}

/** "Note: Harul și pacea". */
function NoteTitle({ item }: { item: ScheduleItem }) {
  const { t } = useTranslation('schedules')
  const mediaText = useMediaItemText(item)
  const name = mediaText?.title ?? scheduleItemShortTitle(item)
  return name ? t('notes.titleOf', { name }) : t('notes.title')
}
