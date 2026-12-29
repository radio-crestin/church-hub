import { Plus } from 'lucide-react'
import type { ReactNode } from 'react'
import { useTranslation } from 'react-i18next'

import { formatShortcutForDisplay } from '~/features/keyboard-shortcuts'
import { AddItemDialog } from '../add-item/components/AddItemDialog'
import { LateAddFinder } from '../add-item/components/LateAddFinder'
import { ADD_ITEM_SHORTCUT } from '../add-item/hooks/useAddItemShortcut'
import { type AddFound, useLateAdds } from '../add-item/hooks/useLateAdds'
import type { AddItemWindows } from '../add-item/types'

interface AddScheduleItemModalProps extends AddItemWindows {
  /** The presentation, or the control room's queue, it adds to. */
  scheduleId: number
  /** Controlled open state. */
  isOpen: boolean
  onOpenChange: (open: boolean) => void
  /** Adds what was found, and says so when it can't. */
  onAdd: AddFound
  /** Where the new item goes, shown under the search. */
  placement?: ReactNode
  /**
   * `false` for a host that opens the modal from its own control — the
   * Programe panel, whose "+" can move into its header's "More" menu.
   */
  showTrigger?: boolean
}

/**
 * The single "add to program" modal: one search for songs, Bible passages,
 * web pages, videos and presentations, over the kinds of items that have a
 * window of their own. Those windows open this one again when dismissed, so
 * "back" works for every branch.
 */
export function AddScheduleItemModal({
  scheduleId,
  isOpen,
  onOpenChange,
  onAdd,
  placement,
  showTrigger = true,
  ...windows
}: AddScheduleItemModalProps) {
  const { t } = useTranslation('common')
  const { waiting, add, addLater, settle } = useLateAdds(onAdd)

  return (
    <>
      {showTrigger && (
        <button
          type="button"
          onClick={() => onOpenChange(true)}
          data-testid="schedule-add-item"
          aria-label={t('addMenu.button')}
          data-tooltip={`${t('addMenu.button')} (${formatShortcutForDisplay(ADD_ITEM_SHORTCUT)})`}
          className="flex items-center justify-center p-2 touch:min-h-11 touch:min-w-11 text-white bg-primary hover:bg-primary/90 rounded-lg transition-colors"
        >
          <Plus size={16} strokeWidth={1.5} />
        </button>
      )}
      {isOpen && (
        <AddItemDialog
          scheduleId={scheduleId}
          windows={windows}
          onAdd={add}
          onAddLater={addLater}
          onClose={() => onOpenChange(false)}
          placement={placement}
        />
      )}
      {waiting
        .filter(({ found }) => !found)
        .map((late) => (
          <LateAddFinder
            key={late.id}
            late={late}
            scheduleId={scheduleId}
            windows={windows}
            onSettled={settle}
          />
        ))}
    </>
  )
}
