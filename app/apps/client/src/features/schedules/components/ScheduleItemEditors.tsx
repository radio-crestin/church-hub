import { useNavigate } from '@tanstack/react-router'
import {
  forwardRef,
  type ReactNode,
  useCallback,
  useImperativeHandle,
  useRef,
  useState,
} from 'react'
import { useTranslation } from 'react-i18next'

import { useAddDeckItem } from '~/features/slides-deck/hooks/useAddDeckItem'
import { useOpenDeckEditor } from '~/features/slides-deck/hooks/useOpenDeckEditor'
import { PptxImportDialog } from '~/features/slides-deck/pptx-import/components/PptxImportDialog'
import { useImportPptxItem } from '~/features/slides-deck/pptx-import/hooks/useImportPptxItem'
import { SongEditorModal } from '~/features/songs/components'
import { useToast } from '~/ui/toast'
import { AddProgramModal } from './AddProgramModal'
import { AddScheduleItemModal } from './AddScheduleItemModal'
import { BiblePassagePickerModal } from './BiblePassagePickerModal'
import { InsertSlideModalWhenOpen } from './InsertSlideModalWhenOpen'
import { ScenePickerModal } from './ScenePickerModal'
import { useAddItemToSchedule } from '../hooks'
import {
  MediaItemEditors,
  type MediaItemEditorsHandle,
} from '../media-items/MediaItemEditors'
import type { ScheduleItem, SlideTemplate } from '../types'

export interface ScheduleItemEditorsHandle {
  /** Opens the "add to program" menu. */
  addItem: () => void
  /** Opens the right editor for this item, by kind. */
  editItem: (item: ScheduleItem) => void
}

interface ScheduleItemEditorsProps {
  scheduleId: number
  /** New items go right after this item; without it, at the end. */
  afterItemId?: number
  /** Where new items go, shown above the add menu's kinds (the control room's). */
  placement?: ReactNode
  /** Called after anything is added or saved, so the caller can refetch. */
  onChanged?: () => void
}

/**
 * Adding and editing a program's items, from anywhere that lists them.
 *
 * Every dialog here is the program page's own — the add menu, the slide
 * editor, the passage picker, the scene picker, the song editor. The Programe
 * panel borrows them wholesale rather than growing a second, thinner set that
 * would drift: an announcement edited from the song page must behave exactly
 * like one edited from the program page.
 *
 * Renders no trigger of its own: adding and editing are driven imperatively
 * through the ref, because their triggers live with the host — the header's
 * "+" (or its row in the header's "More" menu) and a button on each row. The
 * dialogs must stay mounted while that "+" is tucked away in the menu.
 */
export const ScheduleItemEditors = forwardRef<
  ScheduleItemEditorsHandle,
  ScheduleItemEditorsProps
>(function ScheduleItemEditors(
  { scheduleId, afterItemId, placement, onChanged },
  ref,
) {
  const { t } = useTranslation('schedules')
  const { showToast } = useToast()
  const addItemMutation = useAddItemToSchedule()

  const [showAddMenu, setShowAddMenu] = useState(false)
  const [showSlideModal, setShowSlideModal] = useState(false)
  const [slideTemplate, setSlideTemplate] =
    useState<SlideTemplate>('announcement')
  const [editingSlideItem, setEditingSlideItem] = useState<ScheduleItem | null>(
    null,
  )
  const [showBiblePassagePicker, setShowBiblePassagePicker] = useState(false)
  const [editingBiblePassageItem, setEditingBiblePassageItem] =
    useState<ScheduleItem | null>(null)
  const [showScenePicker, setShowScenePicker] = useState(false)
  const [showProgramPicker, setShowProgramPicker] = useState(false)
  const [editingSongId, setEditingSongId] = useState<number | null>(null)
  const mediaEditorsRef = useRef<MediaItemEditorsHandle>(null)
  const addDeck = useAddDeckItem(scheduleId, onChanged)
  const { pptx, importPptx } = useImportPptxItem(scheduleId, onChanged)
  const openDeckEditor = useOpenDeckEditor()
  const navigate = useNavigate()

  useImperativeHandle(
    ref,
    () => ({
      addItem: () => setShowAddMenu(true),
      editItem: (item: ScheduleItem) => {
        if (mediaEditorsRef.current?.edit(item)) return
        if (item.itemType === 'slides') {
          openDeckEditor(item.scheduleId, item.id)
          return
        }
        // A presentation inside it is edited on its own page.
        if (item.itemType === 'schedule' && item.childScheduleId !== null) {
          void navigate({
            to: '/schedules/$scheduleId',
            params: { scheduleId: String(item.childScheduleId) },
          })
          return
        }
        if (item.itemType === 'song' && item.songId) {
          setEditingSongId(item.songId)
        } else if (item.itemType === 'bible_passage') {
          setEditingBiblePassageItem(item)
        } else if (item.itemType === 'slide') {
          setEditingSlideItem(item)
        }
      },
    }),
    [navigate, openDeckEditor],
  )

  const handleAddSong = useCallback(
    (songId: number) => {
      addItemMutation.mutate(
        { scheduleId, input: { songId, afterItemId } },
        {
          onSuccess: () => onChanged?.(),
          onError: () => showToast(t('messages.error'), 'error'),
        },
      )
    },
    [addItemMutation, afterItemId, onChanged, scheduleId, showToast, t],
  )

  const handleSceneSelect = useCallback(
    (obsSceneName: string) => {
      addItemMutation.mutate(
        {
          scheduleId,
          input: { slideType: 'scene', obsSceneName, afterItemId },
        },
        { onSuccess: () => onChanged?.() },
      )
    },
    [addItemMutation, afterItemId, onChanged, scheduleId],
  )

  return (
    <>
      <AddScheduleItemModal
        isOpen={showAddMenu}
        onOpenChange={setShowAddMenu}
        onAddSong={handleAddSong}
        onAddBiblePassage={() => setShowBiblePassagePicker(true)}
        onAddSlide={(template) => {
          setSlideTemplate(template)
          setShowSlideModal(true)
        }}
        onAddScene={() => setShowScenePicker(true)}
        onAddMedia={(type) => mediaEditorsRef.current?.add(type, afterItemId)}
        onAddDeck={() => addDeck(afterItemId)}
        onImportPptx={() => importPptx(afterItemId)}
        onAddProgram={() => setShowProgramPicker(true)}
        placement={placement}
        showTrigger={false}
      />

      {showProgramPicker && (
        <AddProgramModal
          scheduleId={scheduleId}
          afterItemId={afterItemId}
          onClose={(added) => {
            setShowProgramPicker(false)
            if (added) onChanged?.()
            else setShowAddMenu(true)
          }}
        />
      )}

      <PptxImportDialog pptx={pptx} />

      <MediaItemEditors
        ref={mediaEditorsRef}
        scheduleId={scheduleId}
        onChanged={() => onChanged?.()}
        onAddCancelled={() => setShowAddMenu(true)}
      />

      <InsertSlideModalWhenOpen
        isOpen={showSlideModal || !!editingSlideItem}
        onClose={() => {
          // Adding (not editing) came from the type menu — go back to it.
          if (showSlideModal && !editingSlideItem) setShowAddMenu(true)
          setShowSlideModal(false)
          setEditingSlideItem(null)
        }}
        scheduleId={scheduleId}
        afterItemId={editingSlideItem ? undefined : afterItemId}
        initialTemplate={slideTemplate}
        editingItem={
          editingSlideItem
            ? {
                id: editingSlideItem.id,
                slideType: editingSlideItem.slideType,
                slideContent: editingSlideItem.slideContent,
                verseteTineriEntries:
                  editingSlideItem.allVerseteTineriEntries ??
                  editingSlideItem.verseteTineriEntries,
                itemConfig: editingSlideItem.itemConfig,
              }
            : undefined
        }
        onSaved={() => {
          // Done: the slide is in, so the add menu stays closed.
          setShowSlideModal(false)
          setEditingSlideItem(null)
          onChanged?.()
        }}
      />

      <BiblePassagePickerModal
        isOpen={showBiblePassagePicker || !!editingBiblePassageItem}
        onClose={() => {
          if (showBiblePassagePicker && !editingBiblePassageItem) {
            setShowAddMenu(true)
          }
          setShowBiblePassagePicker(false)
          setEditingBiblePassageItem(null)
        }}
        scheduleId={scheduleId}
        editingItem={
          editingBiblePassageItem
            ? {
                id: editingBiblePassageItem.id,
                biblePassageReference:
                  editingBiblePassageItem.biblePassageReference,
              }
            : undefined
        }
        onSaved={() => onChanged?.()}
      />

      <ScenePickerModal
        isOpen={showScenePicker}
        onClose={() => {
          setShowAddMenu(true)
          setShowScenePicker(false)
        }}
        onSceneSelect={(obsSceneName) => {
          handleSceneSelect(obsSceneName)
          setShowScenePicker(false)
        }}
      />

      {editingSongId !== null && (
        <SongEditorModal
          isOpen={editingSongId !== null}
          songId={editingSongId}
          onClose={() => setEditingSongId(null)}
          onSaved={() => onChanged?.()}
        />
      )}
    </>
  )
})
