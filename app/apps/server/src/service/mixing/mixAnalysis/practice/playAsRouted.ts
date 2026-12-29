import { type Parts, practiceAddresses, practiceInputs } from './practiceInputs'
import { audioRequest } from '../../audio/audioSidecarClient'
import { hostFxExtraAddresses } from '../../hostfx/plan/hostFxExtraAddresses'
import { readConsoleRouting } from '../../hostfx/slots/readConsoleRouting'
import { activeSoloLoop } from '../../soloLoop/activeSoloLoop'
import { soloLoopChannels } from '../../soloLoop/soloLoopChannels'
import { x32TapAddresses } from '../taps/x32TapAddresses'

/**
 * The practice card plays on each input what the console sends there now, for `run`; then the band's plain parts
 * again (input n, part n), as recordings and everything else have them.
 */
export async function playAsRouted<T>(run: () => Promise<T>): Promise<T> {
  const snapshot = await readConsoleRouting((kind) => [
    ...hostFxExtraAddresses(kind),
    ...(kind === 'x32' ? x32TapAddresses() : []),
    ...practiceAddresses(kind),
  ])
  await setInputs(
    practiceInputs(
      snapshot,
      snapshot.values,
      soloLoopChannels(activeSoloLoop()),
    ),
  )
  try {
    return await run()
  } finally {
    await setInputs([])
  }
}

const setInputs = (inputs: Parts[]) =>
  audioRequest('devices.practice', {
    inputs: inputs.map((parts) =>
      Object.entries(parts).map(([part, gain]) => [Number(part), gain]),
    ),
  })
