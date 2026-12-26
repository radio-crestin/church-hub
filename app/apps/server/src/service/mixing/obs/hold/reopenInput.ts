import { noteOpened } from './inputOpened'
import { ObsRequestError } from '../../../livestream/obs/ObsRequestError'
import type { InputSettings } from '../inventory/readSettings'
import type { ObsRequester } from '../obsRequester'
import { saveSyncState, syncState } from '../run/syncState'
import { inObsTurn } from '../sound/inObsTurn'

/** No computer's sound device: OBS closes the one it had. */
const NO_DEVICE = 'church-hub-closed'
/** Longer than the gap OBS smooths over, its count going on from before it (cardSlip `JUMP_MS`). */
const CLOSED_MS = 500

const open = (inputName: string, device: string) => ({
  requestType: 'SetInputSettings',
  requestData: { inputName, inputSettings: { device_id: device } },
})

/** Remembers the card an input had while it is closed; null: it has it again. */
function rememberClosed(inputName: string, device: string | null): void {
  const state = syncState()
  const { [inputName]: _, ...closed } = state.closed ?? {}
  state.closed = device ? { ...closed, [inputName]: device } : closed
  saveSyncState()
}

/** The card an input is set to; OBS leaves one that is still its default out of the input's settings. */
async function cardOf(
  obs: ObsRequester,
  inputName: string,
): Promise<string | undefined> {
  const { inputKind, inputSettings } = await obs.request<{
    inputKind: string
    inputSettings: InputSettings
  }>('GetInputSettings', { inputName })
  const { device_id } = inputSettings
  if (device_id === NO_DEVICE) return syncState().closed?.[inputName]
  if (typeof device_id === 'string') return device_id
  const { defaultInputSettings } = await obs.request<{
    defaultInputSettings: InputSettings
  }>('GetInputDefaultSettings', { inputKind })
  const byDefault = defaultInputSettings.device_id
  return typeof byDefault === 'string' ? byDefault : undefined
}

/**
 * Has OBS open an input's sound card again: it counts the card's sound from now on, whatever a computer that stalled
 * did to its count before (cardSlip). OBS closes and opens it by itself, one input at a time, and the card is
 * remembered until it is open again, so the input is never left without it. Its sound is gone meanwhile: never on air.
 * Returns whether it did: it can't for a plug-in that names its card another way.
 */
export function reopenInput(
  obs: ObsRequester,
  inputName: string,
): Promise<boolean> {
  return inObsTurn(async () => {
    const device = await cardOf(obs, inputName)
    if (device === undefined) return false
    rememberClosed(inputName, device)
    await obs.requestInTurn([
      open(inputName, NO_DEVICE),
      { requestType: 'Sleep', requestData: { sleepMillis: CLOSED_MS } },
      open(inputName, device),
    ])
    rememberClosed(inputName, null)
    noteOpened(inputName)
    return true
  })
}

/** An OBS that was closed in the middle of `reopenInput` saved the input without its card: it gets it back. */
export function openLeftClosed(obs: ObsRequester): Promise<void> {
  return inObsTurn(async () => {
    for (const [inputName, device] of Object.entries(
      syncState().closed ?? {},
    )) {
      try {
        const { inputSettings } = await obs.request<{
          inputSettings: InputSettings
        }>('GetInputSettings', { inputName })
        if (inputSettings.device_id === NO_DEVICE) {
          const { requestType, requestData } = open(inputName, device)
          await obs.request(requestType, requestData)
        }
      } catch (error) {
        // Removed from OBS since.
        if (!(error instanceof ObsRequestError)) throw error
      }
      rememberClosed(inputName, null)
    }
  })
}
