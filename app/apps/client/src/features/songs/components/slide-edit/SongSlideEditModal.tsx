import { AlertCircle, Loader2, X } from 'lucide-react'
import { useCallback, useLayoutEffect, useRef, useState } from 'react'
import { useTranslation } from 'react-i18next'

import { usePresentationState, usePreviewScreen } from '~/features/presentation'
import { Button } from '~/ui/button'
import { SlideEditStage } from './SlideEditStage'
import { useSlideAutosave } from '../../hooks/useSlideAutosave'
import { useSong } from '../../hooks/useSong'

interface SongSlideEditModalProps {
  songId: number
  slideId: number
  onClose: () => void
}

/** How long typing rests before it is saved. */
const AUTOSAVE_DELAY_MS = 1000
/** While the song is on the screens, edits reach them as soon as they are saved. */
const LIVE_AUTOSAVE_DELAY_MS = 200

/**
 * One slide of a song, opened over the page to be edited the way the screens
 * show it: the text in place on the slide, and its formatting bar. Every change
 * saves itself, so a live slide changes on the screens as it is typed. Closing
 * it (Done, Escape, a click outside) saves what is left first; a save that
 * fails keeps the dialog open and says so.
 *
 * As a modal dialog it holds the focus, and the page's presenting keys stay
 * out of it while it is open.
 */
export function SongSlideEditModal({
  songId,
  slideId,
  onClose,
}: SongSlideEditModalProps) {
  const { t } = useTranslation(['songs', 'common'])
  const dialogRef = useRef<HTMLDialogElement>(null)
  const pressStartRef = useRef<EventTarget | null>(null)
  const [isShown, setIsShown] = useState(false)
  const [isClosing, setIsClosing] = useState(false)
  const { data: song, isLoading } = useSong(songId)
  const { screen } = usePreviewScreen()
  const { data: presentationState } = usePresentationState()

  const live = presentationState?.temporaryContent
  const isLive = live?.type === 'song' && live.data.songId === songId
  const autosave = useSlideAutosave(
    isLive ? LIVE_AUTOSAVE_DELAY_MS : AUTOSAVE_DELAY_MS,
  )

  // The editor mounts once the dialog is open: opening a modal dialog moves
  // the focus into it, and would take it from an editor already holding it.
  useLayoutEffect(() => {
    const dialog = dialogRef.current
    if (dialog && !dialog.open) dialog.showModal()
    setIsShown(true)
  }, [])

  const close = useCallback(async () => {
    if (isClosing) return
    setIsClosing(true)
    const saved = await autosave.flush()
    setIsClosing(false)
    if (saved) onClose()
  }, [isClosing, autosave, onClose])

  const slide = song?.slides.find((s) => s.id === slideId)

  return (
    <dialog
      ref={dialogRef}
      data-testid="slide-edit-modal"
      aria-labelledby="slide-edit-modal-title"
      onCancel={(event) => {
        event.preventDefault()
        void close()
      }}
      // The dialog sits inside lists whose rows answer clicks and keys (a
      // sortable program item starts a drag on Space): what is typed or clicked
      // in it stays in it. Presses still reach the document, where the
      // formatting bar's menus listen for a click outside them.
      onKeyDown={(event) => event.stopPropagation()}
      onDoubleClick={(event) => event.stopPropagation()}
      onContextMenu={(event) => event.stopPropagation()}
      onMouseDown={(event) => {
        pressStartRef.current = event.target
      }}
      onClick={(event) => {
        event.stopPropagation()
        // Only a press that starts and ends on the backdrop closes it.
        const onBackdrop =
          event.target === dialogRef.current &&
          pressStartRef.current === dialogRef.current
        if (onBackdrop) void close()
      }}
      className="fixed inset-0 m-auto w-[calc(100vw-1rem)] max-w-6xl rounded-xl border border-line bg-panel p-0 shadow-popover backdrop:bg-black/50 sm:w-[calc(100vw-2rem)]"
    >
      <div className="flex flex-col">
        <div className="flex items-center justify-between gap-3 border-b border-line px-4 py-3">
          <div className="min-w-0">
            <h2
              id="slide-edit-modal-title"
              className="text-base font-semibold text-fg"
            >
              {t('songs:slideEditor.title')}
            </h2>
            {song && (
              <p className="truncate text-xs text-fg-hint">{song.title}</p>
            )}
          </div>
          <button
            type="button"
            onClick={() => void close()}
            aria-label={t('common:buttons.close')}
            className="shrink-0 rounded-lg p-1.5 text-fg-label hover:bg-hover hover:text-fg"
          >
            <X size={16} strokeWidth={1.5} />
          </button>
        </div>

        <div className="p-3 sm:p-4">
          {isLoading || !screen || !isShown ? (
            <div className="flex h-48 items-center justify-center">
              <Loader2 className="h-6 w-6 animate-spin text-fg-hint" />
            </div>
          ) : song && slide ? (
            <SlideEditStage
              screen={screen}
              song={song}
              slide={slide}
              onChange={autosave.schedule}
            />
          ) : (
            <p className="py-12 text-center text-sm text-fg-label">
              {t('songs:slideEditor.notFound')}
            </p>
          )}
        </div>

        <div className="flex flex-wrap items-center justify-end gap-2 border-t border-line px-4 py-3">
          {autosave.failed && (
            <p
              role="alert"
              data-testid="slide-edit-error"
              className="mr-auto flex items-center gap-2 text-sm font-medium text-fg"
            >
              <AlertCircle size={16} strokeWidth={1.5} className="shrink-0" />
              {t('songs:slideEditor.saveFailed')}
            </p>
          )}
          {autosave.failed && (
            <Button variant="secondary" onClick={onClose}>
              {t('songs:slideEditor.discard')}
            </Button>
          )}
          <Button
            data-testid="slide-edit-done"
            onClick={() => void close()}
            disabled={isClosing}
          >
            {autosave.failed
              ? t('songs:slideEditor.retry')
              : t('songs:slideEditor.done')}
          </Button>
        </div>
      </div>
    </dialog>
  )
}
