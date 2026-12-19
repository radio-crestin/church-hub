import { ChevronDown, ChevronRight, ListChecks } from 'lucide-react'
import { type ReactNode, useState } from 'react'
import { useTranslation } from 'react-i18next'

import { usePersistedBoolean } from '~/hooks/usePersistedBoolean'
import { ActionMenu } from '~/ui/menu'
import { DeviceActivator } from './DeviceActivator'
import { ParamList } from './ParamList'
import type { ParamWrite } from './paramWrite'
import { useStripPresetItems } from '../../hooks/useStripPresetItems'
import type { MixParamInfo } from '../../types'
import type { Device } from '../../utils/deviceChain'

interface DevicePanelProps {
  device: Device
  disabled?: boolean
  onWrite: ParamWrite
  /** A name per parameter in the full list (a send's bus). */
  labelOf?: (info: MixParamInfo) => string | undefined
  /** Controls for the device's picture, in its title row (the EQ's analyser view). */
  actions?: ReactNode
  /** The device's main controls and its picture. */
  children: ReactNode
}

/**
 * One device of the chain, like Ableton's: a title row with its on/off
 * switch, its name, "⋯" (every parameter; a gate's or compressor's
 * presets, the EQ's Reset) and a fold chevron; folded, only
 * the title row. Its body greys out while it is off.
 */
export function DevicePanel({
  device,
  disabled,
  onWrite,
  labelOf,
  actions,
  children,
}: DevicePanelProps) {
  const { t } = useTranslation('mixing')
  const name = t(`detail.device.${device.kind}`)
  const [folded, setFolded] = usePersistedBoolean(
    `mixing-device-folded-${device.kind}`,
    false,
  )
  const [showAll, setShowAll] = useState(false)
  const presets = useStripPresetItems(device, disabled)
  const isOff = device.activator !== null && device.activator.value === false
  const testId = `mixing-device-${device.kind}`

  return (
    <section
      aria-label={name}
      data-testid={testId}
      data-folded={folded}
      data-off={isOff}
      className={`flex max-h-full shrink-0 snap-start flex-col rounded-xl border border-line bg-panel max-sm:w-full ${
        folded ? 'self-start' : ''
      }`}
    >
      <header className="flex min-h-10 shrink-0 items-center gap-1 pl-1 pr-1">
        {device.activator ? (
          <DeviceActivator
            info={device.activator}
            name={name}
            disabled={disabled}
            onWrite={onWrite}
            testId={`${testId}-on`}
          />
        ) : (
          <span className="w-2" />
        )}
        <h3 className="min-w-0 flex-1 truncate text-sm font-medium text-fg">
          {name}
        </h3>
        {!folded && actions}
        {!folded && (
          <ActionMenu
            size="compact"
            label={t('detail.more', { name })}
            testId={`${testId}-more`}
            items={[
              {
                id: 'all',
                label: showAll ? t('detail.showFewer') : t('detail.showAll'),
                icon: <ListChecks size={18} strokeWidth={1.5} />,
                onSelect: () => setShowAll(!showAll),
                testId: `${testId}-show-all`,
              },
              ...presets,
            ]}
          />
        )}
        <button
          type="button"
          aria-expanded={!folded}
          aria-label={
            folded ? t('detail.unfold', { name }) : t('detail.fold', { name })
          }
          onClick={() => setFolded(!folded)}
          data-testid={`${testId}-fold`}
          className="grid h-8 w-8 place-items-center rounded-lg text-fg-label hover:bg-hover hover:text-fg focus:outline-none focus-visible:ring-1 focus-visible:ring-focus [@media(pointer:coarse)]:h-11 [@media(pointer:coarse)]:w-11"
        >
          {folded ? (
            <ChevronRight size={16} strokeWidth={1.5} />
          ) : (
            <ChevronDown size={16} strokeWidth={1.5} />
          )}
        </button>
      </header>
      {!folded && (
        <div
          className={`min-h-0 flex-1 overflow-y-auto px-3 pb-3 scrollbar-thin ${
            isOff ? 'opacity-50' : ''
          }`}
        >
          {showAll ? (
            <ParamList
              params={device.params}
              disabled={disabled}
              onWrite={onWrite}
              labelOf={labelOf}
            />
          ) : (
            children
          )}
        </div>
      )}
    </section>
  )
}
