import { ScanSearch } from 'lucide-react'
import { useId, useMemo } from 'react'
import { useTranslation } from 'react-i18next'

import { Button } from '~/ui/button/Button'
import { Select } from '~/ui/select'
import { useMonitors, useUpsertScreen } from '../../hooks'
import type { Screen } from '../../types'
import { identifyMonitors } from '../../utils/identifyMonitors'
import { monitorPixelSize } from '../../utils/monitors'
import {
  closeDisplayWindow,
  isDisplayWindowOpen,
  isTauri,
  openDisplayWindow,
} from '../../utils/openDisplayWindow'

/** The "Automatic" choice (no monitor chosen): every option needs a value. */
const AUTO = '__auto__'

interface ScreenMonitorPickerProps {
  screen: Screen
}

/**
 * Picks the physical display a screen projects onto.
 *
 * The same field is written when the operator drags the projection window to
 * another monitor, so the two ways of saying "put it there" agree. Choosing a
 * monitor for a screen whose window is open reopens it there, since a window
 * cannot be handed to another display while it is fullscreen on this one.
 */
export function ScreenMonitorPicker({ screen }: ScreenMonitorPickerProps) {
  const { t } = useTranslation(['settings', 'presentation'])
  const { data: monitors } = useMonitors()
  const upsertScreen = useUpsertScreen()
  const labelId = useId()

  const options = useMemo(() => {
    const list = monitors ?? []
    return [
      {
        value: AUTO,
        label: t('presentation:screens.monitor.auto'),
        description: t('presentation:screens.monitor.autoDescription'),
      },
      // Numbered the way the badges are, so the operator can read the number
      // off the wall and pick the same one here.
      ...list.map((monitor, index) => ({
        value: monitor.name,
        label: monitor.osName
          ? `${index + 1} · ${monitor.osName}`
          : t('presentation:screens.monitor.unnamed', { index: index + 1 }),
        description: (({ width, height }) => `${width}×${height}`)(
          monitorPixelSize(monitor),
        ),
      })),
    ]
  }, [monitors, t])

  // Nothing to choose between in the browser, where the app cannot place a
  // window on a display at all.
  if (!isTauri()) return null

  const handleChange = async (value: number | string | null) => {
    const monitorName = value === AUTO || value === null ? null : String(value)
    // Shown even when the choice has not changed: picking a monitor is how
    // the operator asks which one it is.
    if (monitorName) await identifyMonitors(monitorName)
    if (monitorName === screen.monitorName) return

    await upsertScreen.mutateAsync({
      id: screen.id,
      name: screen.name,
      type: screen.type,
      monitorName,
    })

    // Only a window that is up moves now. One that is closed — a screen that
    // opens when something is presented, say — opens on the new display when
    // its time comes, and picking a display is not a reason to bring it up.
    if (screen.isActive && (await isDisplayWindowOpen(screen.id))) {
      await closeDisplayWindow(screen.id)
      await openDisplayWindow({ ...screen, monitorName }, 'native', false)
    }
  }

  // A monitor the screen names but that is not plugged in stays selected, so
  // unplugging a projector does not silently reassign the screen.
  const value =
    screen.monitorName === null
      ? AUTO
      : (options.find((option) => option.value === screen.monitorName)?.value ??
        screen.monitorName)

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
          options={
            options.some((option) => option.value === value)
              ? options
              : [
                  ...options,
                  {
                    value,
                    label: t('presentation:screens.monitor.disconnected', {
                      name: screen.monitorName,
                    }),
                  },
                ]
          }
          value={value}
          onChange={handleChange}
          testId="screen-monitor-picker"
          disabled={upsertScreen.isPending}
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
