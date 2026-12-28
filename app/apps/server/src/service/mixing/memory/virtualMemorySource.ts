import type { MemorySource } from './types'
import { virtualTag } from '../mixers/consoleTag'
import { describeVirtualDevice } from '../mixers/virtual/device/describeVirtualDevice'
import { findVirtualMixer } from '../mixers/virtual/findVirtualMixer'
import { getRoom } from '../rooms/getRoom'

/** "The mixer" for a virtual mixer: what it is, the console it reads from, its room. */
function virtualFacts(mixerId: string): string {
  const device = describeVirtualDevice(findVirtualMixer(mixerId))
  return [
    `- Name in Church Hub: ${device.name}`,
    "- Model: Church Hub's virtual mixer, made on this computer from its sound inputs and the console's USB channels",
    `- Console it reads from: ${device.sourceName ?? 'whichever console is chosen'}`,
    `- Room: ${getRoom(device.roomId).name}`,
    `- Follows the chosen console now: ${device.following ? 'yes' : 'no'}`,
  ].join('\n')
}

/** A virtual mixer's device memory (deviceId: its id), kept like a console's. */
export function virtualMemorySource(mixerId: string): MemorySource {
  const { name } = virtualTag(findVirtualMixer(mixerId))
  return {
    target: { scope: 'device', key: mixerId },
    title: `Device memory: ${name}`,
    what: `what has been learned about the virtual mixer "${name}": its inputs, its processing, what the stream needs, kept across sessions.`,
    when: `at the start of every session on this mixer (device_memory_get deviceId "${mixerId}"), and at the end to add what you learned (device_memory_add_observation).`,
    getTool: `device_memory_get (deviceId "${mixerId}")`,
    label: `memory of the virtual mixer "${name}"`,
    sections: () => [{ heading: 'The mixer', body: virtualFacts(mixerId) }],
  }
}
