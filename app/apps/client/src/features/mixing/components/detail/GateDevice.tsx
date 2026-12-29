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
import { gateOutput } from '../../utils/dynamicsCurve'

interface GateDeviceProps {
  device: Device
  disabled?: boolean
  onWrite: ParamWrite
}

const KNOBS = [
  'gate/thr',
  'gate/range',
  'gate/attack',
  'gate/hold',
  'gate/release',
]

/** The gate: its curve (how far it turns quiet sounds down), its mode, threshold, range and timing. */
export function GateDevice({ device, disabled, onWrite }: GateDeviceProps) {
  const { t } = useTranslation('mixing')
  const at = (param: string) => findParam(device.params, param)
  const mode = at('gate/mode')
  const threshold = Number(at('gate/thr')?.value ?? -80)
  const range = Number(at('gate/range')?.value ?? 60)
  const modeValue = typeof mode?.value === 'string' ? mode.value : 'GATE'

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
            <DeviceReductionMeter
              device="gate"
              name={t('detail.device.gate')}
            />
          </div>
          <ModelSettings params={model} disabled={disabled} onWrite={onWrite} />
          <SidechainRow
            device={device}
            section="gate"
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
                  gateOutput(input, { threshold, range, mode: modeValue })
                }
                floor={-80}
                threshold={threshold}
                label={t('detail.gate.curve')}
                testId="mixing-gate-curve"
              />
              <DeviceReductionMeter
                device="gate"
                name={t('detail.device.gate')}
              />
            </div>
            {mode && (
              <ParamSelect info={mode} disabled={disabled} onWrite={onWrite} />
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
          section="gate"
          disabled={disabled}
          onWrite={onWrite}
        />
      </div>
    </DevicePanel>
  )
}
