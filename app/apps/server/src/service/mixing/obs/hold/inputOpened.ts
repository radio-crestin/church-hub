import { type CardCount, cardCount, unwatched } from './cardClock'
import { obsConnection } from '../../../livestream/obs/websocket-client'
import type { ObsRequester } from '../obsRequester'
import { saveSyncState, syncState } from '../run/syncState'

/** When OBS opened an input, and the card's count then: it counts the card's sound from there. */
interface Opened {
  at: number
  count: CardCount
}

/** Two readings of one start of OBS are this close. */
const SAME_START_MS = 5_000

let obsStart: Opened | null = null
/** The inputs opened later than OBS itself. */
const later = new Map<string, Opened>()

const openedAt = (at: number): Opened => ({
  at,
  count: unwatched(cardCount(), at - Date.now()),
})

/** OBS is there: its inputs opened when it started, so many frames ago. */
export async function noteObsStart(obs: ObsRequester): Promise<void> {
  const [stats, video] = await Promise.all([
    obs.request<{ renderTotalFrames?: number }>('GetStats'),
    obs.request<{ fpsNumerator: number; fpsDenominator: number }>(
      'GetVideoSettings',
    ),
  ])
  const upMs =
    ((stats.renderTotalFrames ?? 0) * 1000 * video.fpsDenominator) /
    video.fpsNumerator
  const at = Date.now() - upMs
  // Only the connection was gone: the count goes on.
  if (obsStart && Math.abs(obsStart.at - at) < SAME_START_MS) return
  // Another OBS, running since before that one: what was opened there is not its own.
  if (obsStart && at < obsStart.at) syncState().inputsOpened = {}
  obsStart = openedAt(at)
}

/** OBS opened this input's sound card just now. */
export function noteOpened(name: string): void {
  const state = syncState()
  const opened = openedAt(Date.now())
  later.set(name, opened)
  state.inputsOpened = { ...state.inputsOpened, [name]: opened.at }
  saveSyncState()
}

/** Notes each capture of a sound card made in OBS, or given another device, while OBS runs. */
export function noteInputsOpened(): void {
  obsConnection.onEvent((type, { inputName, inputKind }) => {
    if (typeof inputName !== 'string') return
    const made =
      type === 'InputCreated' &&
      typeof inputKind === 'string' &&
      inputKind.includes('input_capture')
    const state = syncState()
    const changed =
      type === 'InputSettingsChanged' &&
      (state.sounds?.some(({ name }) => name === inputName) ||
        state.inputsOpened?.[inputName] !== undefined)
    if (made || changed) noteOpened(inputName)
  })
}

/** When OBS opened this input; null while OBS did not say when it started. */
export function inputOpened(name: string): Opened | null {
  const at = syncState().inputsOpened?.[name]
  if (obsStart === null || at === undefined || at < obsStart.at) return obsStart
  const known = later.get(name)
  if (known?.at === at) return known
  // Church Hub started again since.
  const opened = openedAt(at)
  later.set(name, opened)
  return opened
}
