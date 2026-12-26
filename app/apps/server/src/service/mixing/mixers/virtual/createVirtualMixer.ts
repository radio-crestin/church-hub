import { randomUUID } from 'node:crypto'

import { readVirtualMixers } from './store/readVirtualMixers'
import type { VirtualMixerCopy } from './virtualMixerCopy'
import { defaultBroadcastConfig, LIVE_DEFAULTS } from '../../broadcast/defaults'
import { checkSetup } from '../../broadcast/engine/checkSetup'
import { MixingInputError } from '../../console/mixingErrors'
import { applyMixerTracked } from '../changes/applyMixerTracked'
import { mixerTarget } from '../changes/mixerTarget'
import type { MixerWriter } from '../changes/types'
import { VIRTUAL_MIXER_NAME, virtualTag } from '../consoleTag'
import { type ChosenInput, inputStrips } from '../inputs/inputStrips'
import { listMixerInputs } from '../inputs/listMixerInputs'

const MAX_NAME = 80

/** A mixer's name as given, or "Virtual mixer 2", 3…: the first one free. */
function nameOf(given: string | undefined): string {
  const name = given?.trim()
  if (name) {
    if (name.length <= MAX_NAME) return name
    throw new MixingInputError(`A name is at most ${MAX_NAME} characters`)
  }
  const taken = new Set(
    readVirtualMixers().mixers.map((mixer) => virtualTag(mixer).name),
  )
  let n = 2
  while (taken.has(`${VIRTUAL_MIXER_NAME} ${n}`)) n++
  return `${VIRTUAL_MIXER_NAME} ${n}`
}

/**
 * Makes another virtual mixer from the inputs chosen, each at once a channel of its own, and logs it (its undo removes
 * it). It is switched off and goes nowhere, so nothing that plays now changes.
 */
export async function createVirtualMixer(
  writer: MixerWriter,
  { name, inputs = [] }: { name?: string; inputs?: ChosenInput[] },
): Promise<{ id: string; name: string; groupId: string }> {
  const mixer = {
    id: randomUUID(),
    name: nameOf(name),
    sourceConsoleId: null,
  }
  const config = defaultBroadcastConfig()
  const nodes = [...config.groups, config.master].map((node) => node.name)
  config.channels = inputStrips(inputs, await listMixerInputs(), nodes)
  await checkSetup(config)
  const copy: VirtualMixerCopy = {
    mixer,
    mix: { config, live: { ...LIVE_DEFAULTS } },
    configurations: [],
  }
  const { groupId } = await applyMixerTracked({
    ...writer,
    changes: [
      {
        target: mixerTarget(virtualTag(mixer)),
        param: 'saved',
        value: JSON.stringify(copy),
      },
    ],
  })
  return { id: mixer.id, name: mixer.name, groupId }
}
