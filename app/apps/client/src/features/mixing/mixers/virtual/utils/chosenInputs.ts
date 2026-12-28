import { inputKey } from './inputKey'
import type { ChosenInput, InputSelection, MixerInput } from '../types'

/** The selection as the tools take it, in the list's order: a whole card once, else each of its chosen inputs. */
export function chosenInputs(
  selection: InputSelection,
  inputs: MixerInput[],
): ChosenInput[] {
  return inputs.flatMap((input) => {
    const device = inputKey(input)
    const chosen = selection[device] ?? []
    if (chosen.length === 0) return []
    if (chosen.length === input.channels.length) return [{ device }]
    return input.channels
      .filter(({ source }) => chosen.includes(source))
      .map(({ source }) => ({ device, input: source }))
  })
}
