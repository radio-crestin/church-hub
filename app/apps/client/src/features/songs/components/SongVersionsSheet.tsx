import { type ReactNode, useEffect, useRef } from 'react'

interface SongVersionsSheetProps {
  isOpen: boolean
  onClose: () => void
  /** The versions panel, with its own header and close button. */
  children: ReactNode
}

/**
 * A phone's song versions, opened from the song's ⋯ menu: a modal sheet over
 * the bottom of the screen. A tap outside it, Escape or its close button
 * closes it.
 */
export function SongVersionsSheet({
  isOpen,
  onClose,
  children,
}: SongVersionsSheetProps) {
  const dialogRef = useRef<HTMLDialogElement>(null)

  useEffect(() => {
    const dialog = dialogRef.current
    if (!dialog) return
    if (isOpen && !dialog.open) dialog.showModal()
    if (!isOpen && dialog.open) dialog.close()
  }, [isOpen])

  return (
    <dialog
      ref={dialogRef}
      data-testid="song-versions-sheet"
      onCancel={(event) => {
        event.preventDefault()
        onClose()
      }}
      onClick={(event) => {
        if (event.target === dialogRef.current) onClose()
      }}
      className="touch-targets fixed inset-x-0 top-auto bottom-0 m-0 w-full max-w-none bg-transparent p-2 pb-[max(0.5rem,env(safe-area-inset-bottom))] backdrop:bg-black/50"
    >
      {isOpen && <div className="h-[70dvh]">{children}</div>}
    </dialog>
  )
}
