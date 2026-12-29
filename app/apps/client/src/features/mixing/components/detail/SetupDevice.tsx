import { useTranslation } from 'react-i18next'

import { DevicePanel } from './DevicePanel'
import { ParamBits } from './ParamBits'
import { ParamControl } from './ParamControl'
import { ParamKnob } from './ParamKnob'
import { ParamSelect } from './ParamSelect'
import { ParamSwitch } from './ParamSwitch'
import { ParamText } from './ParamText'
import type { ParamWrite } from './paramWrite'
import { SourcePicker } from './SourcePicker'
import { StereoLinkSwitch } from './StereoLinkSwitch'
import { type Device, findParam } from '../../utils/deviceChain'
import { deviceParamLabel } from '../../utils/deviceParamLabel'

interface SetupDeviceProps {
  device: Device
  disabled?: boolean
  onWrite: ParamWrite
}

/** Shown with their own control; the rest of the device's parameters follow as their type calls for. */
const SHOWN = new Set([
  'name',
  'color',
  'config/insrc',
  'config/rtnsrc',
  'config/srcgrp',
  'config/srcin',
  'config/altgrp',
  'config/altin',
  'config/altsrc',
  'preamp/rtnsw',
  'preamp/rtntrim',
  'mix/lr',
  'mix/st',
  'grp/dca',
  'grp/mute',
  'automix/group',
  'automix/weight',
])

/**
 * The strip's setup, first in the chain: its name and colour on the console,
 * the socket it takes or the USB return it plays instead (a WING: any source, and a spare one), its stereo link,
 * whether it goes to the main mix, its DCAs and mute groups, and its automix
 * group. Only what this strip has.
 */
export function SetupDevice({ device, disabled, onWrite }: SetupDeviceProps) {
  const { t } = useTranslation('mixing')
  const at = (param: string) => findParam(device.params, param)
  const name = at('name')
  const color = at('color')
  const source = at('config/insrc')
  const main = { group: at('config/srcgrp'), number: at('config/srcin') }
  const spare = { group: at('config/altgrp'), number: at('config/altin') }
  const playsSpare = at('config/altsrc')
  const usb = at('preamp/rtnsw')
  const usbSource = at('config/rtnsrc')
  const usbTrim = at('preamp/rtntrim')
  // X Air `mix/lr`, X32 `mix/st`.
  const toMain = at('mix/lr') ?? at('mix/st')
  const dcas = at('grp/dca')
  const muteGroups = at('grp/mute')
  const automix = at('automix/group')
  const weight = at('automix/weight')
  const target = device.params[0]?.target
  const linkable =
    target?.kind === 'channel' || target?.kind === 'bus'
      ? { kind: target.kind, number: target.number }
      : null
  const others = device.params.filter((info) => !SHOWN.has(info.param))

  return (
    <DevicePanel device={device} disabled={disabled} onWrite={onWrite}>
      <div
        data-testid="mixing-setup-device"
        className="flex w-full flex-col gap-3 sm:w-72"
      >
        {(name || color) && (
          <div className="grid grid-cols-2 gap-2">
            {name && (
              <ParamText
                info={name}
                disabled={disabled}
                onWrite={onWrite}
                label={t('detail.setup.name')}
              />
            )}
            {color && (
              <ParamSelect
                info={color}
                disabled={disabled}
                onWrite={onWrite}
                label={t('detail.setup.color')}
              />
            )}
          </div>
        )}
        {(source || usb) && (
          <div className="grid grid-cols-2 items-end gap-2">
            {source && (
              <ParamSelect
                info={source}
                disabled={disabled}
                onWrite={onWrite}
                label={t('detail.setup.source')}
              />
            )}
            {usbSource && (
              <ParamSelect
                info={usbSource}
                disabled={disabled}
                onWrite={onWrite}
                label={t('detail.setup.usbReturn')}
              />
            )}
          </div>
        )}
        {main.group && main.number && (
          <SourcePicker
            group={main.group}
            number={main.number}
            disabled={disabled}
            onWrite={onWrite}
            label={t('detail.setup.source')}
          />
        )}
        {spare.group && spare.number && (
          <SourcePicker
            group={spare.group}
            number={spare.number}
            disabled={disabled}
            onWrite={onWrite}
            label={t('detail.setup.spareSource')}
          />
        )}
        {(usb || toMain || playsSpare || linkable) && (
          <div className="flex flex-wrap items-end gap-2">
            {usb && (
              <div className="flex flex-col gap-1">
                <span className="truncate text-xs text-fg-label">
                  {t('detail.setup.plays')}
                </span>
                <ParamSwitch
                  info={usb}
                  disabled={disabled}
                  onWrite={onWrite}
                  text={t('detail.setup.playsUsb')}
                />
              </div>
            )}
            {playsSpare && (
              <div className="flex flex-col gap-1">
                <span className="truncate text-xs text-fg-label">
                  {t('detail.setup.plays')}
                </span>
                <ParamSwitch
                  info={playsSpare}
                  disabled={disabled}
                  onWrite={onWrite}
                  text={t('detail.setup.playsSpare')}
                />
              </div>
            )}
            {toMain && (
              <div className="flex flex-col gap-1">
                <span className="truncate text-xs text-fg-label">
                  {t('detail.setup.main')}
                </span>
                <ParamSwitch
                  info={toMain}
                  disabled={disabled}
                  onWrite={onWrite}
                  text={t('detail.setup.toMain')}
                />
              </div>
            )}
            {linkable && (
              <StereoLinkSwitch
                kind={linkable.kind}
                number={linkable.number}
                disabled={disabled}
                onWrite={onWrite}
              />
            )}
            {usbTrim && usb?.value === true && (
              <ParamKnob info={usbTrim} disabled={disabled} onWrite={onWrite} />
            )}
          </div>
        )}
        {(dcas || muteGroups) && (
          <div className="flex flex-wrap gap-3">
            {dcas && (
              <ParamBits
                info={dcas}
                disabled={disabled}
                onWrite={onWrite}
                label={t('detail.setup.dcas')}
              />
            )}
            {muteGroups && (
              <ParamBits
                info={muteGroups}
                disabled={disabled}
                onWrite={onWrite}
                label={t('detail.setup.muteGroups')}
              />
            )}
          </div>
        )}
        {(automix || weight) && (
          <div className="flex items-end gap-2">
            {automix && (
              <div className="w-28">
                <ParamSelect
                  info={automix}
                  disabled={disabled}
                  onWrite={onWrite}
                  label={t('detail.setup.automix')}
                />
              </div>
            )}
            {weight && automix?.value !== 'OFF' && (
              <ParamKnob
                info={weight}
                disabled={disabled}
                onWrite={onWrite}
                label={t('detail.setup.weight')}
              />
            )}
          </div>
        )}
        {others.length > 0 && (
          <div className="flex flex-wrap gap-x-1 gap-y-2">
            {others.map((info) => (
              <ParamControl
                key={info.address}
                info={info}
                disabled={disabled}
                onWrite={onWrite}
                label={t(
                  `detail.setup.params.${info.param.replaceAll('/', '.')}`,
                  {
                    defaultValue: deviceParamLabel(info.param, t),
                  },
                )}
              />
            ))}
          </div>
        )}
      </div>
    </DevicePanel>
  )
}
