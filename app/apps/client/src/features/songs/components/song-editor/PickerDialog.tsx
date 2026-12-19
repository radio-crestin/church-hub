import { X } from 'lucide-react'
import { type ReactNode, useId, useLayoutEffect, useRef } from 'react'
import { useTranslation } from 'react-i18next'

interface PickerDialogProps {
  title: string
  onClose: () => void
  testId: string
  children: ReactNode
}

/**
 * The song editor's pickers (a word's chord, a slide's label) as a modal: a
 * title and Close on top, the choices under it. It opens as soon as it is
 * drawn, still in the tap that asked for it, so a field the picker focuses
 * brings a phone's keyboard up. It sits centered in the space the screen has
 * left: between the top and the on-screen keyboard while one is up
 * (followKeyboard), else in the middle. Escape, Close or a tap outside it
 * closes it.
 */
export function PickerDialog({
  title,
  onClose,
  testId,
  children,
}: PickerDialogProps) {
  const { t } = useTranslation('common')
  const dialogRef = useRef<HTMLDialogElement>(null)
  const pressedOn = useRef<EventTarget | null>(null)
  const titleId = useId()

  useLayoutEffect(() => {
    dialogRef.current?.showModal()
  }, [])

  return (
    <dialog
      ref={dialogRef}
      aria-labelledby={titleId}
      data-testid={testId}
      className="inset-x-0 top-[calc(var(--top-inset)+0.75rem)] bottom-[calc(var(--keyboard-height,0px)+0.75rem)] m-auto h-fit max-h-[calc(100dvh-var(--keyboard-height,0px)-var(--top-inset)-1.5rem)] w-[calc(100%-1.5rem)] max-w-md flex-col overflow-hidden rounded-xl border border-line bg-panel p-0 text-fg shadow-popover backdrop:bg-black/50 open:flex"
      // Escape asks to close; the editor closes it by taking it away.
      onCancel={(event) => {
        event.preventDefault()
        onClose()
      }}
      // Escape stays in the picker: the editor around it has its own.
      onKeyDown={(event) => {
        if (event.key === 'Escape') event.stopPropagation()
      }}
      // A press that starts and ends on the backdrop closes it.
      onPointerDown={(event) => {
        pressedOn.current = event.target
      }}
      onClick={(event) => {
        const dialog = dialogRef.current
        if (event.target === dialog && pressedOn.current === dialog) onClose()
      }}
    >
      <div className="flex items-center gap-2 py-2 pr-2 pl-4">
        <h2
          id={titleId}
          className="min-w-0 flex-1 truncate text-base font-semibold"
        >
          {title}
        </h2>
        <button
          type="button"
          onClick={onClose}
          aria-label={t('buttons.close')}
          className="flex size-11 shrink-0 items-center justify-center rounded-md text-fg-label hover:bg-hover sm:size-9"
        >
          <X size={18} />
        </button>
      </div>
      {children}
    </dialog>
  )
}
