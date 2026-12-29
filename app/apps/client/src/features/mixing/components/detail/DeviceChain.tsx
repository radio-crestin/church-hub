import { CompressorDevice } from './CompressorDevice'
import { EqDevice } from './EqDevice'
import { GateDevice } from './GateDevice'
import { InputDevice } from './InputDevice'
import { InsertDevice } from './InsertDevice'
import type { ParamWrite } from './paramWrite'
import { SendsDevice } from './SendsDevice'
import { SetupDevice } from './SetupDevice'
import { AnalyserPanel } from '../../meters/components/AnalyserPanel'
import { useMeterStrip } from '../../meters/context/MeterStripContext'
import type { Device } from '../../utils/deviceChain'

interface DeviceChainProps {
  devices: Device[]
  disabled?: boolean
  onWrite: ParamWrite
}

const DEVICES = {
  setup: SetupDevice,
  input: InputDevice,
  gate: GateDevice,
  eq: EqDevice,
  dyn: CompressorDevice,
  insert: InsertDevice,
  sends: SendsDevice,
} as const

/**
 * The block's devices left to right in signal order, scrolling sideways when
 * they don't fit; on a phone one under the other. The live analyser closes the
 * chain.
 */
export function DeviceChain({ devices, disabled, onWrite }: DeviceChainProps) {
  const stripId = useMeterStrip()
  return (
    <div
      data-testid="mixing-device-chain"
      className="flex items-stretch gap-2 pb-1 max-sm:flex-col sm:h-full sm:min-h-0 sm:overflow-x-auto sm:scrollbar-thin"
    >
      {devices.map((device) => {
        const DeviceView = DEVICES[device.kind]
        return (
          <DeviceView
            key={device.kind}
            device={device}
            disabled={disabled}
            onWrite={onWrite}
          />
        )
      })}
      {stripId && <AnalyserPanel />}
    </div>
  )
}
