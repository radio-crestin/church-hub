import { useTranslation } from 'react-i18next'

import { SwitchRow } from '~/ui/switch/SwitchRow'
import { useToast } from '~/ui/toast/useToast'
import { SettingsGroup } from './SettingsGroup'
import {
  useSaveScreenSwitch,
  useScreen,
  useUpdateScreenContentConfig,
} from '../../hooks'
import type { Screen } from '../../types'

interface ScreenIdleSettingsProps {
  screen: Screen
  /** Its theme, which the clock is part of, is used elsewhere too. */
  isThemeShared: boolean
}

/**
 * What the screen shows when nothing is live: the clock on the empty slide,
 * and whether hiding a slide closes the window. Both can be on: they are why
 * a projector shows the desktop instead of the clock (T-159).
 */
export function ScreenIdleSettings({
  screen,
  isThemeShared,
}: ScreenIdleSettingsProps) {
  const { t } = useTranslation('settings')
  const { showToast } = useToast()
  const switches = useSaveScreenSwitch()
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
    <SettingsGroup
      title={t('sections.screens.groups.idle')}
      testId="screen-group-idle"
    >
      {/* The rows' own padding stands in for the group's */}
      <div className="-mb-2">
        <SwitchRow
          label={t('sections.screens.idle.clock.label')}
          description={t(
            `sections.screens.idle.clock.${isThemeShared ? 'sharedDescription' : 'description'}`,
          )}
          checked={emptySlide?.clockEnabled ?? false}
          onCheckedChange={toggleIdleClock}
          disabled={!emptySlide || updateContentConfig.isPending}
          testId="screen-idle-clock"
        />
        <SwitchRow
          label={t('sections.screens.closeOnEscape.label')}
          description={t('sections.screens.closeOnEscape.description')}
          checked={screen.closeOnEscape}
          onCheckedChange={(value) =>
            switches.save(screen, 'closeOnEscape', value)
          }
          disabled={switches.isPending}
          testId="screen-close-on-escape"
        />
      </div>
    </SettingsGroup>
  )
}
