import { type ReactNode, useEffect, useRef } from 'react'

interface SongPanelSheetProps {
  isOpen: boolean
  onClose: () => void
  /** The panel, with its own header and close button. */
  children: ReactNode
  testId: string
}

/**
 * A side panel of the song (its versions, its music) on a phone, opened from
 * the song's ⋯ menu: a modal sheet over the bottom of the screen. A tap outside it, Escape or its close button
 * closes it.
 */
export function SongPanelSheet({
  isOpen,
  onClose,
  children,
  testId,
}: SongPanelSheetProps) {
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
      data-testid={testId}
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
