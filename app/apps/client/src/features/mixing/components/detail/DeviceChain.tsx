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
 * they don't fit; on a phone one device fills the width and the next is a
 * swipe away. The live analyser closes the chain.
 */
export function DeviceChain({ devices, disabled, onWrite }: DeviceChainProps) {
  const stripId = useMeterStrip()
  return (
    <div
      data-testid="mixing-device-chain"
      className="flex h-full min-h-0 snap-x snap-mandatory items-stretch gap-2 overflow-x-auto pb-1 scrollbar-thin sm:snap-none"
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
