import { Monitor, MonitorOff } from 'lucide-react'
import { useTranslation } from 'react-i18next'

import { Button } from '~/ui/button/Button'
import { useToast } from '~/ui/toast/useToast'
import { useUpsertScreen } from '../../hooks'
import type { Screen } from '../../types'
import {
  closeDisplayWindow,
  openDisplayWindow,
} from '../../utils/openDisplayWindow'

interface ScreenWindowRowProps {
  screen: Screen
}

/** Whether the screen's window is open now, and the button that turns it. */
export function ScreenWindowRow({ screen }: ScreenWindowRowProps) {
  const { t } = useTranslation('settings')
  const { showToast } = useToast()
  const upsertScreen = useUpsertScreen()
  const isOpen = screen.isActive
  const Icon = isOpen ? MonitorOff : Monitor

  // Open or close the window now (persisted through isActive).
  const toggleWindow = async () => {
    try {
      await upsertScreen.mutateAsync({
        id: screen.id,
        name: screen.name,
        type: screen.type,
        isActive: !isOpen,
      })
      if (isOpen) await closeDisplayWindow(screen.id)
      else await openDisplayWindow({ ...screen, isActive: true })
      showToast(
        t(
          `sections.screens.toast.${isOpen ? 'windowClosed' : 'windowOpened'}`,
          {
            name: screen.name,
          },
        ),
        'success',
      )
    } catch {
      showToast(t('sections.screens.toast.toggleError'), 'error')
    }
  }

  return (
    <div className="flex flex-wrap items-center justify-between gap-x-3 gap-y-2 py-3">
      <div className="min-w-0">
        <p className="text-sm font-medium text-fg">
          {t('sections.screens.window.label')}
        </p>
        <p
          data-testid="screen-window-status"
          className="mt-0.5 text-xs text-fg-hint"
        >
          {t(`sections.screens.window.${isOpen ? 'isOpen' : 'isClosed'}`)}
        </p>
      </div>
      <Button
        variant="secondary"
        size="sm"
        onClick={toggleWindow}
        disabled={upsertScreen.isPending}
        data-testid="screen-window-toggle"
        className="shrink-0"
      >
        <Icon size={16} strokeWidth={1.5} />
        {t(`sections.screens.window.${isOpen ? 'close' : 'open'}`)}
      </Button>
    </div>
  )
}
