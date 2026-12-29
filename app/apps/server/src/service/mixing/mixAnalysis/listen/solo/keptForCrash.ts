import { activeConsoleId } from '../../../hostfx/slots/activeConsoleId'
import { deleteListen } from '../../../listen/store/deleteListen'
import { upsertListen } from '../../../listen/store/upsertListen'
import type { Listener, SoloState } from '../../../listen/types'

/**
 * Keeps the solos and the solo bus's settings as they were before Church Hub changes them, as a capture's listen on no
 * strip of its own: when it stops midway or loses the console, endInterruptedSolo puts them back at the next connect.
 * Returns what forgets them once they are back.
 */
export function keptForCrash(by: Listener, saved: SoloState): () => void {
  const consoleId = activeConsoleId()
  upsertListen({
    consoleId,
    id: crypto.randomUUID(),
    strip: '',
    label: 'the headphones cable',
    // Turned off first, then back on when it was on: any switch does.
    soloSwitch: 1,
    mode: null,
    modeAddress: null,
    since: Date.now(),
    by: { ...by, forCapture: true },
    saved,
  })
  return () => deleteListen(consoleId)
}
