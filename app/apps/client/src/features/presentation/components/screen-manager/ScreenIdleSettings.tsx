import { useTranslation } from 'react-i18next'

import { SwitchRow } from '~/ui/switch/SwitchRow'
import { useToast } from '~/ui/toast/useToast'
import { SettingsGroup } from './SettingsGroup'
import { useScreen, useUpdateScreenContentConfig } from '../../hooks'
import type { Screen } from '../../types'

interface ScreenIdleSettingsProps {
  screen: Screen
  onCloseOnEscapeChange: (value: boolean) => void
  /** The screen itself is being saved. */
  busy: boolean
}

/**
 * What the screen shows when nothing is live: the clock on the empty slide,
 * or no window at all. First on the card, beside the window it governs,
 * because it is why a projector shows the desktop instead of the clock
 * (T-159). Two columns when the card is wide enough, stacked otherwise.
 */
export function ScreenIdleSettings({
  screen,
  onCloseOnEscapeChange,
  busy,
}: ScreenIdleSettingsProps) {
  const { t } = useTranslation('settings')
  const { showToast } = useToast()
  const updateContentConfig = useUpdateScreenContentConfig()
  const { data: screenWithConfigs } = useScreen(screen.id)
  const emptySlide = screenWithConfigs?.contentConfigs.empty

  const toggleIdleClock = async (clockEnabled: boolean) => {
    if (!emptySlide) return
    try {
      await updateContentConfig.mutateAsync({
        screenId: screen.id,
        contentType: 'empty',
        config: { ...emptySlide, clockEnabled },
      })
      showToast(t('sections.screens.toast.saved'), 'success')
    } catch {
      showToast(t('sections.screens.toast.saveError'), 'error')
    }
  }

  return (
    <div className="@container">
      <SettingsGroup
        title={t('sections.screens.groups.idle')}
        testId="screen-group-idle"
        bodyClassName="grid divide-y divide-line/60 @xl:grid-cols-2 @xl:gap-x-6 @xl:divide-y-0"
      >
        <SwitchRow
          label={t('sections.screens.idle.clock.label')}
          description={t('sections.screens.idle.clock.description')}
          checked={emptySlide?.clockEnabled ?? false}
          onCheckedChange={toggleIdleClock}
          disabled={!emptySlide || updateContentConfig.isPending}
          testId="screen-idle-clock"
        />
        <SwitchRow
          label={t('sections.screens.closeOnEscape.label')}
          description={t('sections.screens.closeOnEscape.description')}
          checked={screen.closeOnEscape}
          onCheckedChange={onCloseOnEscapeChange}
          disabled={busy}
          testId="screen-close-on-escape"
        />
      </SettingsGroup>
    </div>
  )
}
