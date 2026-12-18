import { X } from 'lucide-react'
import { type ReactNode, useEffect, useRef } from 'react'
import { useTranslation } from 'react-i18next'

import { HeaderIconButton } from '~/ui/button'

interface RecordingsDialogProps {
  title: string
  onClose: () => void
  children: ReactNode
  testId: string
}

/**
 * A modal over the Recordings view (Import): open while it is mounted,
 * closed with Escape, the X or a click on the backdrop; focus goes back to
 * the button that opened it.
 */
export function RecordingsDialog({
  title,
  onClose,
  children,
  testId,
}: RecordingsDialogProps) {
  const { t } = useTranslation('mixing')
  const dialogRef = useRef<HTMLDialogElement>(null)
  const pressedOn = useRef<EventTarget | null>(null)

  useEffect(() => {
    // Unmounted, the dialog is already out of the page, so the browser can't
    // give focus back itself.
    const opener = document.activeElement
    dialogRef.current?.showModal()
    return () => {
      if (opener instanceof HTMLElement) opener.focus()
    }
  }, [])

  return (
    <dialog
      ref={dialogRef}
      aria-label={title}
      data-testid={testId}
      className="fixed inset-0 m-auto max-h-[85dvh] w-[min(48rem,calc(100vw-2rem))] flex-col open:flex rounded-xl border border-line bg-panel p-0 text-fg shadow-popover backdrop:bg-app/70"
      onCancel={(event) => {
        event.preventDefault()
        onClose()
      }}
      onMouseDown={(event) => {
        pressedOn.current = event.target
      }}
      onClick={(event) => {
        const dialog = dialogRef.current
        if (event.target === dialog && pressedOn.current === dialog) onClose()
      }}
    >
      <div className="flex h-12 shrink-0 items-center gap-2 border-b border-line pl-5 pr-2">
        <h2 className="min-w-0 flex-1 truncate text-base font-medium text-fg">
          {title}
        </h2>
        <HeaderIconButton
          label={t('recordings.close', { panel: title })}
          onClick={onClose}
        >
          <X strokeWidth={1.5} className="h-4 w-4" />
        </HeaderIconButton>
      </div>
      <div className="flex min-h-0 flex-col gap-4 overflow-y-auto p-5 scrollbar-thin max-md:p-4">
        {children}
      </div>
    </dialog>
  )
}
