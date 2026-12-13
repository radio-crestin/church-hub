import { X } from 'lucide-react'
import { useEffect, useRef } from 'react'
import { useTranslation } from 'react-i18next'

import { NativeAppChoice } from './NativeAppChoice'
import { WebAppChoice } from './WebAppChoice'
import type { InstallChoices } from '../hooks/useInstallChoices'
import { installerTexts } from '../utils/installerTexts'

interface InstallDialogProps {
  choices: InstallChoices
  onClose: () => void
}

/**
 * The Install button's dialog: the desktop app first, recommended, then the
 * web app where this browser can install it; a bottom sheet on a phone,
 * which is told where the desktop app goes. Its code loads when opened.
 */
export default function InstallDialog({
  choices,
  onClose,
}: InstallDialogProps) {
  const { t, i18n } = useTranslation(['sidebar', 'common'])
  const dialogRef = useRef<HTMLDialogElement>(null)
  const close = () => dialogRef.current?.close()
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
      className="mx-0 mb-0 mt-auto max-h-[85dvh] w-full max-w-none overflow-y-auto rounded-t-xl border-t border-line bg-panel p-0 pb-[env(safe-area-inset-bottom)] text-fg shadow-popover backdrop:bg-black/50 md:m-auto md:max-h-[calc(100dvh-2rem)] md:w-[calc(100%-2rem)] md:max-w-md md:rounded-xl md:border md:pb-0"
      data-testid="install-dialog"
    >
      <header className="flex items-center gap-3 py-2 pl-4 pr-2 md:pl-5">
        <h2 id="install-app-title" className="flex-1 text-base font-semibold">
          {t('installApp.title')}
        </h2>
        <button
          type="button"
          onClick={close}
          aria-label={t('common:buttons.close')}
          className="flex h-11 w-11 shrink-0 items-center justify-center rounded-lg text-fg-label hover:bg-hover hover:text-fg focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-focus md:h-8 md:w-8"
          data-testid="install-dialog-close"
        >
          <X strokeWidth={1.5} className="h-5 w-5 md:h-4 md:w-4" />
        </button>
      </header>
      <div className="px-4 pb-4 md:px-5 md:pb-5">
        <div className="divide-y divide-line">
          {choices.native && <NativeAppChoice />}
          {choices.web && (
            <WebAppChoice
              way={choices.web}
              only={!choices.native}
              onPrompt={close}
            />
          )}
        </div>
        {!choices.native && (
          <p
            className="mt-4 text-xs text-fg-hint"
            data-testid="install-phone-note"
          >
            {installerTexts(i18n.language).cta.notes.phone}
          </p>
        )}
      </div>
    </dialog>
  )
}
