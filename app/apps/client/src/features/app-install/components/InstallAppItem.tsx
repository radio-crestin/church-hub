import { Download } from 'lucide-react'
import { lazy, Suspense, useState } from 'react'
import { useTranslation } from 'react-i18next'

import { useInstallChoices } from '../hooks/useInstallChoices'

const InstallDialog = lazy(() => import('./InstallDialog'))

/**
 * The web app's Install row, in the sidebar's foot: it opens the choice of
 * the desktop app or the web app. Gone where there is nothing to install
 * (inside the app, in the installed web app).
 */
export function InstallAppItem({ isCollapsed }: { isCollapsed: boolean }) {
  const { t } = useTranslation('sidebar')
  const choices = useInstallChoices()
  const [open, setOpen] = useState(false)
  if (!choices) return null
  const label = t('installApp.button')

  return (
    <>
      <button
        type="button"
        onClick={() => setOpen(true)}
        aria-haspopup="dialog"
        aria-label={isCollapsed ? label : undefined}
        className={`flex w-full items-center gap-3 rounded-lg px-3 py-2.5 text-fg-label transition-colors duration-150 hover:bg-hover hover:text-fg focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-focus md:h-9 md:px-2.5 md:py-0 ${isCollapsed ? 'md:justify-center' : ''}`}
        data-testid="install-app"
      >
        <Download
          size={18}
          strokeWidth={1.5}
          className="shrink-0"
          aria-hidden
        />
        <span
          className={`text-sm font-medium ${isCollapsed ? 'md:hidden' : ''}`}
        >
          {label}
        </span>
      </button>
      {open && (
        <Suspense fallback={null}>
          <InstallDialog choices={choices} onClose={() => setOpen(false)} />
        </Suspense>
      )}
    </>
  )
}
