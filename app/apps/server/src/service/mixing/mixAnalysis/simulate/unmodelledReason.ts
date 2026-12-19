/** Why a channel parameter the chain doesn't render is left out, by its path under the channel. */
const REASONS: [RegExp, string][] = [
  [/^mix\/on$/, 'muting is silence, nothing to measure'],
  [/^mix\/pan$/, 'one mono track has no sides'],
  [/^mix\//, "a send changes what a bus gets, not the channel's own sound"],
  [/^insert\//, "the insert's effect is not modelled"],
  [/^preamp\/invert$/, 'polarity alone sounds the same'],
  [/^(gate|dyn)\/filter\//, 'the key filter is not modelled'],
  [/^headamp\//, 'phantom power does not change the sound'],
  [/^(config|grp|automix)\//, 'not part of the sound'],
]

/** The reason a change to `path` isn't rendered. */
export function unmodelledReason(path: string): string {
  return REASONS.find(([pattern]) => pattern.test(path))?.[1] ?? 'not modelled'
}
