import { noteOpened } from './inputOpened'
import { readSettings } from '../inventory/readSettings'
import type { ObsRequester } from '../obsRequester'

/** No computer's sound device: OBS closes the one it had. */
const NO_DEVICE = 'church-hub-closed'
/** Longer than the gap OBS smooths over, its count going on from before it (cardSlip `JUMP_MS`). */
const CLOSED_MS = 500

/**
 * Has OBS open an input's sound card again: it counts the card's sound from now on, whatever a computer that stalled
 * did to its count before (cardSlip). OBS closes and opens it by itself, so the input is never left without its card.
 * Its sound is gone meanwhile: never on air.
 */
export async function reopenInput(
  obs: ObsRequester,
  inputName: string,
): Promise<void> {
  const { device_id } = await readSettings(obs, inputName)
  if (typeof device_id !== 'string') return
  const open = (device: string) => ({
    requestType: 'SetInputSettings',
    requestData: { inputName, inputSettings: { device_id: device } },
  })
  await obs.requestInTurn([
    open(NO_DEVICE),
    { requestType: 'Sleep', requestData: { sleepMillis: CLOSED_MS } },
    open(device_id),
  ])
  noteOpened(inputName)
}
