import { Check, Pencil } from 'lucide-react'
import { useTranslation } from 'react-i18next'

import { IconMenu } from '~/ui/menu'
import { useHasPermission } from '~/ui/PermissionGate'
import { useToast } from '~/ui/toast/useToast'
import { MonitorSwap } from './MonitorSwap'
import { usePreviewScreen } from '../hooks/usePreviewScreen'
import { useScreens } from '../hooks/useScreens'
import { useSetPreviewScreen } from '../hooks/useSetPreviewScreen'
import { openQuickScreenEdit } from '../quick-screen-edit/store/quickScreenEdit'
import type { TemporaryContent } from '../types'

interface PreviewScreenPickerProps {
  /** Which way the list opens: up from a bottom row of controls, down from a header. */
  placement?: 'up' | 'down'
  /** Which edge of the button the list lines up with. */
  align?: 'start' | 'end'
  /** What the preview shows instead of the live content (a staged slide). */
  previewContent?: TemporaryContent | null
}

/**
 * Which screen the previews mirror: an icon button beside the preview's
 * controls that opens a small list of the screens. Each row's pencil edits
 * how that screen shows the current slide, over the page. Hidden when the
 * user may not edit screens.
 */
export function PreviewScreenPicker({
  placement = 'up',
  align = 'end',
  previewContent = null,
}: PreviewScreenPickerProps) {
  const { t } = useTranslation('presentation')
  const { showToast } = useToast()
  const { data: screens } = useScreens()
  const { previewScreen } = usePreviewScreen()
  const { setPreviewScreen, isPending } = useSetPreviewScreen()
  const canEdit = useHasPermission('displays.edit')

  if (!canEdit || !screens || !previewScreen) return null

  const choose = async (screenId: number) => {
    const screen = screens.find((s) => s.id === screenId)
    if (!screen || screen.id === previewScreen.id || isPending) return
    try {
      await setPreviewScreen(screen)
      showToast(
        t('previewScreenPicker.changed', { name: screen.name }),
        'success',
      )
    } catch (error) {
      // biome-ignore lint/suspicious/noConsole: surface why the switch failed
      console.error('[preview-screen] Failed to change it:', error)
      showToast(t('previewScreenPicker.error'), 'error')
    }
  }

  return (
    <IconMenu
      icon={MonitorSwap}
      label={t('previewScreenPicker.change', { name: previewScreen.name })}
      menuLabel={t('previewScreenPicker.label')}
      testId="preview-screen-picker"
      value={previewScreen.id}
      prefer={placement}
      align={align}
      widthClass="min-w-52 max-w-80"
    >
      {(close) => (
        <>
          <p className="px-2 pt-1 pb-1.5 text-xs text-fg-hint">
            {t('previewScreenPicker.label')}
          </p>
          {screens.map((screen) => {
            const isCurrent = screen.id === previewScreen.id
            return (
              <div key={screen.id} className="flex items-center gap-1">
                <button
                  type="button"
                  role="menuitemradio"
                  aria-checked={isCurrent}
                  data-testid={`preview-screen-option-${screen.id}`}
                  onClick={() => {
                    close()
                    void choose(screen.id)
                  }}
                  className={`flex min-h-11 min-w-0 flex-1 items-center gap-2 rounded-lg px-2 text-left text-sm transition-colors hover:bg-hover focus-visible:bg-hover focus-visible:outline-none md:min-h-8 ${
                    isCurrent ? 'text-fg' : 'text-fg-body'
                  }`}
                >
                  <span className="min-w-0 flex-1 truncate">{screen.name}</span>
                  {isCurrent && (
                    <Check
                      size={16}
                      strokeWidth={1.75}
                      className="shrink-0 text-primary"
                    />
                  )}
                </button>
                <button
                  type="button"
                  role="menuitem"
                  data-testid={`preview-screen-edit-${screen.id}`}
                  aria-label={t('quickScreenEdit.edit', { name: screen.name })}
                  title={t('quickScreenEdit.edit', { name: screen.name })}
                  onClick={() => {
                    close()
                    openQuickScreenEdit({ screenId: screen.id, previewContent })
                  }}
                  className="flex h-11 w-11 shrink-0 items-center justify-center rounded-lg text-fg-label transition-colors hover:bg-hover hover:text-fg focus-visible:bg-hover focus-visible:text-fg focus-visible:outline-none md:h-8 md:w-8"
                >
                  <Pencil size={16} strokeWidth={1.5} aria-hidden />
                </button>
              </div>
            )
          })}
        </>
      )}
    </IconMenu>
  )
}
