import type { Input } from './draft'
import { guessRole } from './guessRole'
import type { ModelLimits } from './modelLimits'
import { SOURCE_RULES } from './sourceRules'
import { MixingInputError } from '../../console/mixingErrors'
import type { ConsoleInput } from '../types'

const STEREO_SUFFIX = /\s*(?:\b|[-_ ])(L|R|left|right)$/i

const baseName = (name: string) =>
  name.replace(STEREO_SUFFIX, '').trim().toLowerCase()
const sideOf = (name: string) =>
  STEREO_SUFFIX.exec(name)?.[1]?.[0]?.toUpperCase() as 'L' | 'R' | undefined

/** "OH L" + "OH R", "Keys L" + "Keys R": one stereo source on two channels. */
function pairStereo(inputs: Input[]): void {
  for (const left of inputs) {
    if (sideOf(left.name) !== 'L' || left.pairOf) continue
    const right = inputs.find(
      (r) =>
        r !== left &&
        !r.pairOf &&
        sideOf(r.name) === 'R' &&
        r.role === left.role &&
        baseName(r.name) === baseName(left.name),
    )
    if (!right) continue
    left.pairOf = right
    left.side = 'L'
    right.pairOf = left
    right.side = 'R'
  }
}

/** The inputs with their roles and starting points, stereo pairs found; refuses a channel the console lacks or two inputs on one channel. */
export function normalizeInputs(
  given: ConsoleInput[],
  limits: ModelLimits,
): Input[] {
  const seen = new Set<number>()
  const inputs = given.map((input): Input => {
    if (input.channel < 1 || input.channel > limits.channels)
      throw new MixingInputError(
        `"${input.name}" is on channel ${input.channel}: this console has ${limits.channels}`,
      )
    if (seen.has(input.channel))
      throw new MixingInputError(`Two inputs on channel ${input.channel}`)
    seen.add(input.channel)
    const role = input.role ?? guessRole(input.name)
    return {
      ...input,
      role,
      roleGiven: input.role !== undefined,
      rule: SOURCE_RULES[role],
    }
  })
  pairStereo(inputs)
  return inputs
}
