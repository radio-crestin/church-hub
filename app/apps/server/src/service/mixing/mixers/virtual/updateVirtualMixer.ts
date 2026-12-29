import { describeVirtualDevice } from './device/describeVirtualDevice'
import type { VirtualDevice } from './device/types'
import { findVirtualMixer } from './findVirtualMixer'
import { MixingInputError } from '../../console/mixingErrors'
import { applyMixerTracked } from '../changes/applyMixerTracked'
import { mixerTarget } from '../changes/mixerTarget'
import type { MixerValue, MixerWriter } from '../changes/types'
import { virtualTag } from '../consoleTag'

/** Renames a virtual mixer, or changes the console it reads from or its room (null: none of its own); what is left out stays. */
export async function updateVirtualMixer(
  id: string,
  edit: {
    name?: string
    sourceConsoleId?: string | null
    roomId?: string | null
  },
  writer: MixerWriter,
): Promise<VirtualDevice> {
  if (edit.name !== undefined && !edit.name.trim()) {
    throw new MixingInputError('A name needs at least one letter')
  }
  const target = mixerTarget(virtualTag(findVirtualMixer(id)))
  const changes: MixerValue[] = (
    [
      ['name', edit.name?.trim()],
      ['sourceConsoleId', edit.sourceConsoleId],
      ['roomId', edit.roomId],
    ] as const
  ).flatMap(([param, value]) =>
    value === undefined ? [] : [{ target, param, value: value ?? '' }],
  )
  await applyMixerTracked({ ...writer, changes })
  return describeVirtualDevice(findVirtualMixer(id))
}
