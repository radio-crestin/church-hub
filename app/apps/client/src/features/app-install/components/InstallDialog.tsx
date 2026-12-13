import { X } from 'lucide-react'
import { useEffect, useRef } from 'react'
import { useTranslation } from 'react-i18next'

import { NativeAppChoice } from './NativeAppChoice'
import { WebAppChoice } from './WebAppChoice'
import type { InstallChoices } from '../hooks/useInstallChoices'

interface InstallDialogProps {
  choices: InstallChoices
  onClose: () => void
}

/**
 * The Install button's dialog: the desktop app first, recommended, then the
 * web app where this browser can install it. Its code loads when opened.
 */
export default function InstallDialog({
  choices,
  onClose,
}: InstallDialogProps) {
  const { t } = useTranslation(['sidebar', 'common'])
  const dialogRef = useRef<HTMLDialogElement>(null)
  // A press that starts and ends on the backdrop closes it.
  const pressedOutside = useRef(false)

  useEffect(() => {
    dialogRef.current?.showModal()
  }, [])

  return (
    <dialog
      ref={dialogRef}
      onClose={onClose}
      onMouseDown={(event) => {
        pressedOutside.current = event.target === event.currentTarget
      }}
      onClick={(event) => {
        if (pressedOutside.current && event.target === event.currentTarget) {
          event.currentTarget.close()
        }
      }}
      aria-labelledby="install-app-title"
      className="m-auto max-h-[calc(100dvh-2rem)] w-[calc(100%-2rem)] max-w-md overflow-y-auto rounded-xl border border-line bg-panel p-0 text-fg shadow-popover backdrop:bg-black/50"
      data-testid="install-dialog"
    >
      <header className="flex items-center gap-3 py-2 pl-4 pr-2 md:pl-5">
        <h2 id="install-app-title" className="flex-1 text-base font-semibold">
          {t('installApp.title')}
        </h2>
        <button
          type="button"
          onClick={() => dialogRef.current?.close()}
          aria-label={t('common:buttons.close')}
          className="flex h-11 w-11 shrink-0 items-center justify-center rounded-lg text-fg-label hover:bg-hover hover:text-fg focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-focus md:h-8 md:w-8"
          data-testid="install-dialog-close"
        >
          <X strokeWidth={1.5} className="h-5 w-5 md:h-4 md:w-4" />
        </button>
      </header>
      <div className="space-y-3 px-4 pb-4 md:px-5 md:pb-5">
        {choices.native && <NativeAppChoice />}
        {choices.web && <WebAppChoice way={choices.web} />}
      </div>
    </dialog>
  )
}
