import { useTranslation } from 'react-i18next'

import { ParamKnob } from './ParamKnob'
import { ParamSelect } from './ParamSelect'
import { ParamSwitch } from './ParamSwitch'
import type { ParamWrite } from './paramWrite'
import { type Device, findParam } from '../../utils/deviceChain'

interface SidechainRowProps {
  device: Device
  /** The gate's (`gate`) or the compressor's (`dyn`). */
  section: 'gate' | 'dyn'
  disabled?: boolean
  onWrite: ParamWrite
}

/**
 * What the gate or the compressor listens to: its own signal or another
 * strip's (the key), and the filter that shapes it, so a kick can open a gate
 * or a voice duck the music. Nothing when the console has no key for it.
 */
export function SidechainRow({
  device,
  section,
  disabled,
  onWrite,
}: SidechainRowProps) {
  const { t } = useTranslation('mixing')
  const at = (param: string) => findParam(device.params, `${section}/${param}`)
  const source = at('keysrc')
  const filterOn = at('filter/on')
  const filterType = at('filter/type')
  const filterFrequency = at('filter/f')
  if (!source && !filterOn) return null
  return (
    <div
      role="group"
      aria-label={t('detail.sidechain.label')}
      data-testid={`mixing-${section}-sidechain`}
      className="flex flex-wrap items-end gap-2 border-t border-line pt-2"
    >
      {source && (
        <div className="w-28">
          <ParamSelect
            info={source}
            disabled={disabled}
            onWrite={onWrite}
            label={t('detail.sidechain.source')}
          />
        </div>
      )}
      {filterOn && (
        <div className="flex flex-col gap-1">
          <span className="truncate text-xs text-fg-label">
            {t('detail.sidechain.filter')}
          </span>
          <ParamSwitch
            info={filterOn}
            disabled={disabled}
            onWrite={onWrite}
            text={filterOn.value === true ? t('detail.on') : t('detail.off')}
          />
        </div>
      )}
      {filterType && filterOn?.value === true && (
        <div className="w-24">
          <ParamSelect
            info={filterType}
            disabled={disabled}
            onWrite={onWrite}
            label={t('detail.sidechain.filterType')}
          />
        </div>
      )}
      {filterFrequency && filterOn?.value === true && (
        <ParamKnob
          info={filterFrequency}
          disabled={disabled}
          onWrite={onWrite}
          label={t('detail.sidechain.frequency')}
        />
      )}
    </div>
  )
}
