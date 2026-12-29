import { useTranslation } from 'react-i18next'

import { DevicePanel } from './DevicePanel'
import { ModelSettings } from './ModelSettings'
import { ParamKnob } from './ParamKnob'
import { ParamSelect } from './ParamSelect'
import type { ParamWrite } from './paramWrite'
import { SidechainRow } from './SidechainRow'
import { TransferCurve } from './TransferCurve'
import { DeviceReductionMeter } from '../../meters/components/DeviceReductionMeter'
import { type Device, findParam, modelParams } from '../../utils/deviceChain'
import { compressorOutput, ratioValue } from '../../utils/dynamicsCurve'

interface CompressorDeviceProps {
  device: Device
  disabled?: boolean
  onWrite: ParamWrite
}

const KNOBS = [
  'dyn/thr',
  'dyn/knee',
  'dyn/mgain',
  'dyn/attack',
  'dyn/release',
  'dyn/mix',
]

/** The compressor: its transfer curve, mode and ratio, threshold, knee, make-up gain and timing. */
export function CompressorDevice({
  device,
  disabled,
  onWrite,
}: CompressorDeviceProps) {
  const { t } = useTranslation('mixing')
  const at = (param: string) => findParam(device.params, param)
  const mode = at('dyn/mode')
  const ratio = at('dyn/ratio')
  const threshold = Number(at('dyn/thr')?.value ?? 0)
  const knee = Number(at('dyn/knee')?.value ?? 0)
  const expander = mode?.value === 'EXP'
  const ratioNumber = ratioValue(
    typeof ratio?.value === 'string' ? ratio.value : null,
  )

  const model = modelParams(device.params)
  if (model.length > 0) {
    return (
      <DevicePanel device={device} disabled={disabled} onWrite={onWrite}>
        <div className="flex flex-col gap-3">
          <div className="flex items-start gap-2">
            {mode && (
              <div className="min-w-0 flex-1">
                <ParamSelect
                  info={mode}
                  disabled={disabled}
                  onWrite={onWrite}
                />
              </div>
            )}
            <DeviceReductionMeter device="comp" name={t('detail.device.dyn')} />
          </div>
          <ModelSettings params={model} disabled={disabled} onWrite={onWrite} />
          <SidechainRow
            device={device}
            section="dyn"
            disabled={disabled}
            onWrite={onWrite}
          />
        </div>
      </DevicePanel>
    )
  }

  return (
    <DevicePanel device={device} disabled={disabled} onWrite={onWrite}>
      <div className="flex flex-col gap-3">
        <div className="flex flex-wrap gap-3 sm:flex-nowrap">
          <div className="flex shrink-0 flex-col gap-2">
            <div className="flex gap-1.5">
              <TransferCurve
                output={(input) =>
                  compressorOutput(input, {
                    threshold,
                    ratio: ratioNumber,
                    knee,
                    expander,
                  })
                }
                floor={-60}
                threshold={threshold}
                label={t('detail.dyn.curve')}
                testId="mixing-dyn-curve"
              />
              <DeviceReductionMeter
                device="comp"
                name={t('detail.device.dyn')}
              />
            </div>
            {mode && (
              <ParamSelect info={mode} disabled={disabled} onWrite={onWrite} />
            )}
            {ratio && (
              <ParamSelect info={ratio} disabled={disabled} onWrite={onWrite} />
            )}
          </div>
          <div className="grid grid-cols-3 content-start gap-x-1 gap-y-2">
            {KNOBS.map((param) => {
              const info = at(param)
              return info ? (
                <ParamKnob
                  key={param}
                  info={info}
                  disabled={disabled}
                  onWrite={onWrite}
                />
              ) : null
            })}
          </div>
        </div>
        <SidechainRow
          device={device}
          section="dyn"
          disabled={disabled}
          onWrite={onWrite}
        />
      </div>
    </DevicePanel>
  )
}
