import { ScanSearch } from 'lucide-react'
import { useId, useState } from 'react'
import { useTranslation } from 'react-i18next'

import { useEffectOnChange } from '~/hooks/useEffectOnChange'
import { Button } from '~/ui/button/Button'
import { Select } from '~/ui/select'
import { useToast } from '~/ui/toast/useToast'
import { createLogger } from '~/utils/logger'
import { useMonitors, useUpsertScreen } from '../../hooks'
import type { Screen } from '../../types'
import { identifyMonitors } from '../../utils/identifyMonitors'
import { monitorPixelSize } from '../../utils/monitors'
import { isTauri } from '../../utils/openDisplayWindow'

const logger = createLogger('app:screen')

/** The "Automatic" choice (no monitor chosen): every option needs a value. */
const AUTO = '__auto__'

interface ScreenMonitorPickerProps {
  screen: Screen
}

/**
 * Picks the physical displays a screen projects onto: one, or several that
 * all show the same.
 *
 * The same list is written when the operator drags a projection window to
 * another monitor, so the two ways of saying "put it there" agree. The windows
 * of a screen that is up follow the choice (`useFollowDisplays`); one that is
 * closed opens on it when its time comes.
 */
export function ScreenMonitorPicker({ screen }: ScreenMonitorPickerProps) {
  const { t } = useTranslation(['settings', 'presentation'])
  const { showToast } = useToast()
  const { data: monitors = [] } = useMonitors()
  const upsertScreen = useUpsertScreen()
  const labelId = useId()

  // Ticked at once, so a second tick builds on the first while it is saved.
  const [chosen, setChosen] = useState(screen.monitorNames)
  useEffectOnChange(() => setChosen(screen.monitorNames), [screen.monitorNames])

  // Nothing to choose between in the browser, where the app cannot place a
  // window on a display at all.
  if (!isTauri()) return null

  const options = [
    {
      value: AUTO,
      label: t('presentation:screens.monitor.auto'),
      description: t('presentation:screens.monitor.autoDescription'),
    },
    // Numbered the way the badges are, so the operator can read the number
    // off the wall and pick the same one here.
    ...monitors.map((monitor, index) => {
      const { width, height } = monitorPixelSize(monitor)
      return {
        value: monitor.name,
        label: monitor.osName
          ? `${index + 1} · ${monitor.osName}`
          : t('presentation:screens.monitor.unnamed', { index: index + 1 }),
        description: `${width}×${height}`,
      }
    }),
    // A monitor the screen names but that is not plugged in stays ticked, so
    // unplugging a projector does not silently reassign the screen.
    ...chosen
      .filter((name) => !monitors.some((monitor) => monitor.name === name))
      .map((name) => ({
        value: name,
        label: t('presentation:screens.monitor.disconnected', { name }),
      })),
  ]

  const ticked = chosen.length > 0 ? chosen : [AUTO]
  const label =
    ticked.length > 1
      ? t('presentation:screens.monitor.several', { count: ticked.length })
      : (options.find(({ value }) => value === ticked[0])?.label ?? '')

  const handleTick = async (value: string) => {
    const isAdded = value !== AUTO && !chosen.includes(value)
    const monitorNames = isAdded
      ? [...chosen, value]
      : chosen.filter((name) => value !== AUTO && name !== value)
    setChosen(monitorNames)
    // The number on the wall shows which monitor was just ticked.
    if (isAdded) void identifyMonitors(value)

    try {
      await upsertScreen.mutateAsync({
        id: screen.id,
        name: screen.name,
        type: screen.type,
        monitorNames,
      })
    } catch (error) {
      logger.error(`Failed to save the monitors of ${screen.id}:`, error)
      setChosen(screen.monitorNames)
      showToast(t('sections.screens.toast.saveError'), 'error')
    }
  }

  return (
    <div className="flex flex-col gap-2 py-3 @md:flex-row @md:items-center @md:justify-between @md:gap-6">
      <div className="min-w-0">
        <p id={labelId} className="text-sm font-medium text-fg">
          {t('presentation:screens.monitor.label')}
        </p>
        <p className="mt-0.5 text-xs text-fg-hint">
          {t('presentation:screens.monitor.description')}
        </p>
      </div>
      <div className="flex flex-wrap items-center gap-1 @md:w-80 @md:shrink-0">
        <Select
          options={options}
          value={null}
          several={{ values: ticked, label }}
          onChange={(value) => void handleTick(value)}
          testId="screen-monitor-picker"
          aria-labelledby={labelId}
          className="min-w-44 flex-1"
        />
        <Button
          variant="ghost"
          size="sm"
          className="shrink-0"
          onClick={() => identifyMonitors()}
          data-tooltip={t('presentation:screens.monitor.identifyTooltip')}
        >
          <ScanSearch size={16} strokeWidth={1.5} />
          <span className="ml-1">
            {t('presentation:screens.monitor.identify')}
          </span>
        </Button>
      </div>
    </div>
  )
}
