import { X } from 'lucide-react'
import { type ReactNode, useLayoutEffect, useRef } from 'react'
import { useTranslation } from 'react-i18next'

interface HostFxDialogProps {
  title: string
  /** One line under the title: what the dialog is about. */
  description?: ReactNode
  onClose: () => void
  /** The buttons at the bottom, the primary one last; none when there is nothing to confirm. */
  footer?: ReactNode
  /** False while a stray tap beside it would lose something: then only Escape and the X close it. */
  closesOutside?: boolean
  children: ReactNode
  testId: string
}

/**
 * The Host FX dialogs' shell: a modal on a computer, a bottom sheet on a
 * phone, closed with Escape, a tap outside or its X. Opens as it mounts.
 */
export function HostFxDialog({
  title,
  description,
  onClose,
  footer,
  closesOutside = true,
  children,
  testId,
}: HostFxDialogProps) {
  const { t } = useTranslation('mixing')
  const ref = useRef<HTMLDialogElement>(null)
  const downOnBackdrop = useRef(false)

  // A layout effect: it closes while still in the page, so focus goes back to
  // the button that opened it.
  useLayoutEffect(() => {
    const dialog = ref.current
    dialog?.showModal()
    return () => dialog?.close()
  }, [])

  return (
    <dialog
      ref={ref}
      aria-label={title}
      data-testid={testId}
      onCancel={(event) => {
        event.preventDefault()
        onClose()
      }}
      onMouseDown={(event) => {
        downOnBackdrop.current = event.target === ref.current
      }}
      onClick={(event) => {
        if (!closesOutside) return
        if (downOnBackdrop.current && event.target === ref.current) onClose()
      }}
      className="m-auto whitespace-normal text-left w-[min(36rem,calc(100vw-2rem))] max-h-[85dvh] rounded-xl border border-line bg-panel p-0 text-fg shadow-popover backdrop:bg-app/60 max-sm:mb-0 max-sm:w-full max-sm:max-w-full max-sm:rounded-b-none"
    >
      <div className="flex max-h-[85dvh] flex-col">
        <header className="flex shrink-0 items-start gap-2 border-b border-line py-3 pl-5 pr-2">
          <div className="min-w-0 flex-1 py-1">
            <h2 className="text-base font-semibold text-fg">{title}</h2>
            {description && (
              <p className="mt-0.5 text-sm text-fg-hint">{description}</p>
            )}
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label={t('hostFx.close')}
            className="grid h-8 w-8 shrink-0 place-items-center rounded-lg text-fg-label hover:bg-hover hover:text-fg focus:outline-none focus-visible:ring-1 focus-visible:ring-focus max-sm:h-11 max-sm:w-11"
          >
            <X size={16} strokeWidth={1.5} />
          </button>
        </header>
        <div className="min-h-0 flex-1 overflow-y-auto px-5 py-4 scrollbar-thin max-sm:pb-[max(1rem,env(safe-area-inset-bottom))]">
          {children}
        </div>
        {footer && (
          <footer className="flex shrink-0 flex-wrap items-center justify-end gap-2 border-t border-line px-5 py-3">
            {footer}
          </footer>
        )}
      </div>
    </dialog>
  )
}
