import type { MemorySource } from './types'
import { VIRTUAL_MIXER_ID } from '../mixers/types'
import { describeVirtualDevice } from '../mixers/virtual/device/describeVirtualDevice'
import { readVirtualDevice } from '../mixers/virtual/device/readVirtualDevice'
import { VIRTUAL_DEVICE_NAME } from '../mixers/virtual/device/upsertVirtualDevice'
import { getRoom } from '../rooms/getRoom'

/** "The mixer" for the broadcast mix: what it is, the console it reads from, its room. */
function virtualFacts(): string {
  const settings = readVirtualDevice()
  const device = describeVirtualDevice(
    settings ?? { name: VIRTUAL_DEVICE_NAME, sourceConsoleId: null },
  )
  return [
    `- Name in Church Hub: ${device.name}`,
    "- Model: Church Hub's virtual mixer (the broadcast mix), made on this computer from the console's USB channels",
    `- Reads from: ${device.sourceName ?? 'whichever console is chosen'}`,
    `- Room: ${getRoom(device.roomId).name}`,
    `- Follows the chosen console now: ${device.following ? 'yes' : 'no'}`,
  ].join('\n')
}

/** The broadcast mix's device memory (deviceId "virtual"), kept like a console's. */
export function virtualMemorySource(): MemorySource {
  const name = readVirtualDevice()?.name ?? VIRTUAL_DEVICE_NAME
  return {
    target: { scope: 'device', key: VIRTUAL_MIXER_ID },
    title: `Device memory: ${name}`,
    what: `what has been learned about the broadcast mix (${name}): its inputs, its processing, what the stream needs, kept across sessions.`,
    when: 'at the start of every session on the broadcast mix (device_memory_get deviceId "virtual"), and at the end to add what you learned (device_memory_add_observation).',
    getTool: `device_memory_get (deviceId "${VIRTUAL_MIXER_ID}")`,
    label: `memory of the broadcast mix "${name}"`,
    sections: () => [{ heading: 'The mixer', body: virtualFacts() }],
  }
}
