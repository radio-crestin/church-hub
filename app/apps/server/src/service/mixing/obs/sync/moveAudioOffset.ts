import type { ObsRequester } from '../obsRequester'
import { turns } from '../turns'

/** One block of a source's sound in OBS is 20 ms at most: by now OBS has used the offset. */
const TAKEN_MS = 150

interface Move {
  /** Where it stops on the way, for OBS to take the last one. */
  through?: number
  to: number
}

/** One move at a time: a second one would start from the first's stop on the way, and be undone by its end. */
const inTurn = turns()
const passing = new Map<string, Required<Move>>()

/** An input's audio sync offset, in ms. One that is only on its way is already where it goes. */
export async function readAudioOffset(
  obs: ObsRequester,
  inputName: string,
): Promise<number> {
  const { inputAudioSyncOffset } = await obs.request<{
    inputAudioSyncOffset: number
  }>('GetInputAudioSyncOffset', { inputName })
  const move = passing.get(inputName)
  return move?.through === inputAudioSyncOffset ? move.to : inputAudioSyncOffset
}

/** Moves an input's audio sync offset as `plan` says from where it is now; null leaves it there. */
export function moveAudioOffset(
  obs: ObsRequester,
  inputName: string,
  plan: (now: number) => Move | null,
): Promise<void> {
  const set = (inputAudioSyncOffset: number) =>
    obs.request('SetInputAudioSyncOffset', { inputName, inputAudioSyncOffset })
  return inTurn(async () => {
    const move = plan(await readAudioOffset(obs, inputName))
    if (!move) return
    const { through, to } = move
    try {
      if (through !== undefined) {
        passing.set(inputName, { through, to })
        await set(through)
        await Bun.sleep(TAKEN_MS)
      }
      await set(to)
    } finally {
      passing.delete(inputName)
    }
  })
}
