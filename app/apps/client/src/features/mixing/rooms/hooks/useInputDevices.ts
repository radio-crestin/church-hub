import { useMixingTool } from '../../agents/hooks/useMixingTool'

export interface InputDevice {
  id: string
  name: string
  inputs: number
  /** Looks like a Behringer/Midas mixer's USB interface. */
  mixer: boolean
  defaultInput: boolean
}

/**
 * The computer's sound cards that can record (osc_list_audio_devices), the
 * console's USB interface first. Undefined while they load or when the
 * audio process can't run here.
 */
export function useInputDevices(enabled: boolean) {
  const { data } = useMixingTool<{ devices: InputDevice[] }>(
    'rooms',
    'osc_list_audio_devices',
    {},
    enabled,
  )
  return data?.devices
    .filter((d) => d.inputs > 0 && d.id !== 'null')
    .sort((a, b) => Number(b.mixer) - Number(a.mixer))
}
