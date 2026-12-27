import { listAudioDevices } from '../mixing/audio/listAudioDevices'

/** The computer's microphones and speakers, as plugged in now. */
export async function listSoundDevices() {
  const devices = await listAudioDevices(true)
  return devices
    .filter((device) => device.id !== 'null')
    .map((device) => ({
      id: device.id,
      name: device.name,
      inputChannels: device.inputs,
      outputChannels: device.outputs,
      isDefaultInput: device.defaultInput,
      isDefaultOutput: device.defaultOutput,
    }))
}
