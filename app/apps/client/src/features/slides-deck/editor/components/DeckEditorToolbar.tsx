import {
  BringToFront,
  Copy,
  Lock,
  Redo2,
  SendToBack,
  Trash2,
  Undo2,
  Unlock,
} from 'lucide-react'
import { useTranslation } from 'react-i18next'

import { useIsPhone } from '~/hooks/useIsPhone'
import { BackButton, HeaderIconButton } from '~/ui/button'
import { PageHeader } from '~/ui/page'
import { type DeckInsertChoice, InsertMenu } from './InsertMenu'
import type { DeckElement } from '../../types'
import type { DeckSaveStatus } from '../state/useDeckAutosave'

interface DeckEditorToolbarProps {
  title: string
  /** The presentation the back button returns to, by name. */
  backTo: string
  status: DeckSaveStatus
  selected: DeckElement | undefined
  canUndo: boolean
  canRedo: boolean
  onBack: () => void
  onInsert: (choice: DeckInsertChoice) => void
  onUndo: () => void
  onRedo: () => void
  onOrder: (direction: 'forward' | 'backward') => void
  onToggleLock: () => void
  onDuplicate: () => void
  onDelete: () => void
}

/**
 * The editor's bar: back, Insert, undo/redo, the selected element's order,
 * lock, copy, delete, and whether it is saved. On a phone the page's top bar
 * has back, the save state, undo and redo; the rest is a row under it.
 */
export function DeckEditorToolbar({
  title,
  backTo,
  status,
  selected,
  canUndo,
  canRedo,
  onBack,
  onInsert,
  onUndo,
  onRedo,
  onOrder,
  onToggleLock,
  onDuplicate,
  onDelete,
}: DeckEditorToolbarProps) {
  const { t } = useTranslation('schedules')
  const isPhone = useIsPhone()
  const none = !selected
  const back = (
    <BackButton
      destination={backTo}
      onClick={onBack}
      testId="deck-editor-back"
    />
  )
  const saveStatus = (
    <span
      data-testid="deck-editor-status"
      data-status={status}
      className={`text-xs md:ml-auto ${status === 'error' ? 'text-warning' : 'text-fg-hint'}`}
    >
      {t(`deckEditor.status.${status}`)}
    </span>
  )
  const undoRedo = (
    <>
      <HeaderIconButton
        label={t('deckEditor.undo')}
        onClick={onUndo}
        disabled={!canUndo}
        data-testid="deck-editor-undo"
      >
        <Undo2 size={16} strokeWidth={1.5} />
      </HeaderIconButton>
      <HeaderIconButton
        label={t('deckEditor.redo')}
        onClick={onRedo}
        disabled={!canRedo}
        data-testid="deck-editor-redo"
      >
        <Redo2 size={16} strokeWidth={1.5} />
      </HeaderIconButton>
    </>
  )
  return (
    <>
      {isPhone && (
        <PageHeader
          back={back}
          title={title}
          meta={saveStatus}
          actions={undoRedo}
        />
      )}
      <header className="touch-targets flex flex-wrap items-center gap-1 border-b border-line bg-panel px-2 py-1.5 max-md:rounded-xl max-md:border">
        {!isPhone && (
          <>
            {back}
            <h1 className="mr-2 max-w-[12rem] truncate text-base font-semibold text-fg sm:max-w-xs">
              {title}
            </h1>
          </>
        )}
        <InsertMenu onInsert={onInsert} />
        <span className="mx-1 h-5 w-px bg-line" />
        {!isPhone && (
          <>
            {undoRedo}
            <span className="mx-1 h-5 w-px bg-line" />
          </>
        )}
        <HeaderIconButton
          label={t('deckEditor.bringForward')}
          onClick={() => onOrder('forward')}
          disabled={none}
        >
          <BringToFront size={16} strokeWidth={1.5} />
        </HeaderIconButton>
        <HeaderIconButton
          label={t('deckEditor.sendBackward')}
          onClick={() => onOrder('backward')}
          disabled={none}
        >
          <SendToBack size={16} strokeWidth={1.5} />
        </HeaderIconButton>
        <HeaderIconButton
          label={
            selected?.locked ? t('deckEditor.unlock') : t('deckEditor.lock')
          }
          onClick={onToggleLock}
          disabled={none}
          data-testid="deck-editor-lock"
        >
          {selected?.locked ? (
            <Unlock size={16} strokeWidth={1.5} />
          ) : (
            <Lock size={16} strokeWidth={1.5} />
          )}
        </HeaderIconButton>
        <HeaderIconButton
          label={t('deckEditor.duplicate')}
          onClick={onDuplicate}
          disabled={none}
        >
          <Copy size={16} strokeWidth={1.5} />
        </HeaderIconButton>
        <HeaderIconButton
          label={t('deckEditor.delete')}
          onClick={onDelete}
          disabled={none || selected?.locked}
          data-testid="deck-editor-delete"
        >
          <Trash2 size={16} strokeWidth={1.5} />
        </HeaderIconButton>
        {!isPhone && saveStatus}
      </header>
    </>
  )
}
