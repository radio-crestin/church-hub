import { emitInputMeterFrame } from './inputMeterFrames'
import { inputsFrame } from './inputsFrame'
import { setFailedInputs, setWatchedInputs } from './watchedInputs'
import { onAudioEvent } from '../../../audio/audioSidecarClient'
import { emitMixingEvent } from '../../../mixingEvents'

/** Hands the sound inputs' levels to the pages watching them, and says when one can't be opened. */
export function watchInputEvents(): void {
  onAudioEvent((event) => {
    if (event.event === 'process.exited') setWatchedInputs(new Map())
    if (event.event !== 'devices.levels') return
    emitInputMeterFrame(inputsFrame(event.levels as Record<string, number[]>))
    // An ASIO card is never opened only to listen: no fault of its own.
    const failed = Object.entries(
      (event.failed ?? {}) as Record<string, string>,
    )
    if (
      setFailedInputs(
        Object.fromEntries(failed.filter(([, why]) => why !== 'asio')),
      )
    )
      emitMixingEvent({ type: 'broadcast' })
  })
}
