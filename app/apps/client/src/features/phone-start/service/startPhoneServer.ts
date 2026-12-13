import { startGuest } from '~/features/public-app/service/startWebApp'
import { updateLoadingMessage } from '~/features/startup/loadingScreen'
import { startupText } from '~/features/startup/startupText'
import { addGuestSampleSongs } from './addGuestSampleSongs'
import { keepFirstScreenLook } from './keepFirstScreenLook'
import {
  forgetGuestChoice,
  type PhoneMode,
  sampleSongsAdded,
} from './phoneMode'
import { startPhoneDemo } from './startPhoneDemo'
import { settleWithin } from '../utils/settleWithin'

/** How long a guest's start waits for the sample songs (a slow network). */
const SAMPLE_SONGS_WAIT_MS = 20_000

/**
 * Starts the phone app's own server in this webview, the web app's guest
 * or demo server, with the app's API on it; true once the app may show.
 * A guest's library gets the sample songs until it has them (offline, it
 * opens without them).
 * False: it couldn't start, and the loading page says so, with "Try
 * again". A guest's choice is let go then, so that it opens the first
 * screen, not the same failure (the demo is never kept anyway).
 */
export async function startPhoneServer(mode: PhoneMode): Promise<boolean> {
  if (mode === 'demo') return startPhoneDemo()
  if (!(await startGuest())) {
    forgetGuestChoice()
    return false
  }
  await keepFirstScreenLook()
  if (!sampleSongsAdded()) {
    updateLoadingMessage(startupText('addingSampleSongs'))
    await settleWithin(addGuestSampleSongs(), SAMPLE_SONGS_WAIT_MS, false)
  }
  return true
}
