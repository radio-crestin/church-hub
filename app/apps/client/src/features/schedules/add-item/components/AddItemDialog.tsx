import { X } from 'lucide-react'
import {
  type ReactNode,
  useEffect,
  useLayoutEffect,
  useRef,
  useState,
} from 'react'
import { useTranslation } from 'react-i18next'

import { shortcutFromKeyboardEvent } from '~/features/keyboard-shortcuts/utils/shortcutFromKeyboardEvent'
import { SongSearchPicker } from '~/features/songs/components/SongSearchPicker'
import { useSong } from '~/features/songs/hooks/useSong'
import { BackButton } from '~/ui/button'
import { ignoreHeldEnter } from '~/utils/ignoreHeldEnter'
import { isTouchScreen } from '~/utils/isTouchScreen'
import { AddItemPreview } from './AddItemPreview'
import { AddItemSearch } from './AddItemSearch'
import type { AddToScheduleInput } from '../../types'
import { useAddItemResults } from '../hooks/useAddItemResults'
import { ADD_ITEM_SHORTCUT } from '../hooks/useAddItemShortcut'
import { usePickedResult } from '../hooks/usePickedResult'
import { songMatch } from '../hooks/useSongMatches'
import type { AddItemMatch, AddItemResult, AddItemWindows } from '../types'

/** `match` and `song`: what was found, on a page of its own. */
type Step = 'search' | 'match' | 'library' | 'song'

/** Where Escape and the back button lead. */
const BACK: Record<Step, Step | null> = {
  search: null,
  match: 'search',
  library: 'search',
  song: 'library',
}

interface AddItemDialogProps {
  scheduleId: number
  windows: AddItemWindows
  onAdd: (input: AddToScheduleInput, name: string) => void
  /** Enter was pressed on it, and the next thing asked for, before it was found. */
  onAddLater: (typed: string, steps: number) => void
  onClose: () => void
  placement?: ReactNode
}

/** The add window; mounted while it is open. */
export function AddItemDialog({
  scheduleId,
  windows,
  onAdd,
  onAddLater,
  onClose,
  placement,
}: AddItemDialogProps) {
  const { t } = useTranslation('common')
  const dialogRef = useRef<HTMLDialogElement>(null)
  const addRef = useRef<HTMLButtonElement>(null)
  const [step, setStep] = useState<Step>('search')
  const [query, setQuery] = useState('')
  /** What the library is searched for; null until it is opened. */
  const [libraryQuery, setLibraryQuery] = useState<string | null>(null)
  const [librarySongId, setLibrarySongId] = useState<number | null>(null)
  const { data: librarySong } = useSong(librarySongId)

  /** Its page is left with it open: it opens again with the page. */
  const isAwayRef = useRef(false)
  // Closed as it goes, the keyboard is back where it was: on the Add button.
  useLayoutEffect(() => {
    const dialog = dialogRef.current
    isAwayRef.current = false
    dialog?.showModal()
    // A phone's keyboard would hide the kinds before anyone wants to type.
    if (isTouchScreen()) (document.activeElement as HTMLElement | null)?.blur()
    return () => {
      isAwayRef.current = true
      dialog?.close()
    }
  }, [])

  // Closed at once, saved behind it: the next one can be asked for meanwhile.
  const choose = (result: AddItemResult) => {
    if ('opens' in result) {
      if (!result.staysHere) onClose()
      result.opens()
      return
    }
    if (!result.adds) return
    onClose()
    onAdd(result.adds, result.title)
  }

  const { groups, foundFor, isSettled } = useAddItemResults(
    query.trim(),
    scheduleId,
    windows,
    (typed) => {
      setLibraryQuery(typed)
      setStep('library')
    },
  )
  const { picked, isPickCurrent, pick, onKeyDown, isEnterWaiting, stepsAhead } =
    usePickedResult({ groups, isSettled, onChoose: choose })
  const search = (next: string) => {
    setQuery(next)
    pick(null)
  }

  const shown: AddItemMatch | null =
    step === 'match' && picked && 'adds' in picked
      ? picked
      : step === 'song' && librarySong
        ? songMatch({
            ...librarySong,
            categoryName: librarySong.category?.name,
          })
        : null

  // Enter adds the song once it is there to see.
  const shownKey = shown?.key
  useEffect(() => {
    if (shownKey && !isTouchScreen()) addRef.current?.focus()
  }, [shownKey])

  const back = BACK[step]
  const goBack = () => (back ? setStep(back) : onClose())

  return (
    <dialog
      ref={dialogRef}
      aria-label={t('addMenu.title')}
      data-testid="add-schedule-item-modal"
      onKeyDownCapture={ignoreHeldEnter}
      // Escape, before the browser takes it: at the second one in a row Chrome
      // closes a dialog whatever `cancel` answers.
      onKeyDown={(event) => {
        if (shortcutFromKeyboardEvent(event) === ADD_ITEM_SHORTCUT) {
          event.preventDefault()
          // A fresh search; what Enter waits for goes on being looked for.
          if (isEnterWaiting) onAddLater(query.trim(), stepsAhead)
          search('')
          setStep('search')
          return
        }
        if (event.key !== 'Escape') return
        event.preventDefault()
        goBack()
      }}
      onCancel={(event) => {
        event.preventDefault()
        goBack()
      }}
      onClose={() => {
        if (!isAwayRef.current) onClose()
      }}
      onClick={(event) => {
        if (event.target === dialogRef.current) onClose()
      }}
      // The library has a whole window's room: nobody browses it by a keyhole.
      className={`fixed inset-0 m-auto max-w-none overflow-hidden rounded-[10px] border border-line bg-panel p-0 shadow-popover backdrop:bg-black/50 max-md:h-[calc(100dvh-2rem)] max-md:w-[calc(100vw-2rem)] ${
        step === 'library' || step === 'song'
          ? 'h-[90dvh] w-[90vw]'
          : 'h-[min(40rem,85dvh)] w-[min(56rem,calc(100vw-2rem))]'
      }`}
    >
      <div className="flex h-full flex-col">
        {back && (
          <div className="flex shrink-0 items-center justify-between gap-2 border-b border-line p-3">
            <div className="flex min-w-0 items-center gap-2">
              <BackButton
                destination={
                  back === 'library'
                    ? t('addMenu.searchSong')
                    : t('addMenu.title')
                }
                onClick={goBack}
                testId="add-schedule-item-back"
              />
              {step === 'library' && (
                <h2 className="truncate text-base font-semibold text-fg">
                  {t('addMenu.searchSong')}
                </h2>
              )}
            </div>
            <button
              aria-label={t('buttons.close')}
              type="button"
              onClick={onClose}
              className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg text-fg-label hover:bg-hover touch:h-11 touch:w-11"
            >
              <X size={18} strokeWidth={1.5} />
            </button>
          </div>
        )}

        {/* Search and library stay behind what they lead to, so that going
            back finds them as they were left. */}
        <AddItemSearch
          isShown={step === 'search'}
          query={query}
          onQueryChange={search}
          onKeyDown={onKeyDown}
          groups={groups}
          foundFor={foundFor}
          isSettled={isSettled}
          picked={picked}
          isPickCurrent={isPickCurrent}
          onPick={pick}
          onChoose={choose}
          onOpenMatch={() => setStep('match')}
          isWaiting={isEnterWaiting}
          placement={placement}
          onClose={onClose}
        />
        {libraryQuery !== null && (
          <div
            className={`min-h-0 flex-1 flex-col p-4 ${step === 'library' ? 'flex' : 'hidden'}`}
          >
            <SongSearchPicker
              key={libraryQuery}
              initialQuery={libraryQuery}
              autoFocus={step === 'library'}
              onSongSelect={(songId) => {
                setLibrarySongId(songId)
                setStep('song')
              }}
              className="flex-1"
            />
          </div>
        )}
        {shown && (
          <AddItemPreview
            match={shown}
            onAdd={() => choose(shown)}
            addRef={addRef}
          />
        )}
      </div>
    </dialog>
  )
}
