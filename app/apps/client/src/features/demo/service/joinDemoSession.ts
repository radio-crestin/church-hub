import { followServer, type OpenerServer } from '~/features/browser-server'
import { showLoadingNotice } from '~/features/startup/loadingScreen'
import { startupText } from '~/features/startup/startupText'
import { demoChannelName, demoSessionLockName } from '../demoSession'

/** How often a screen waiting for its demo looks for the landing tab. */
const CHECK_MS = 1000
/** Missed this many checks in a row, it is closed: a reloading tab is back sooner. */
const MISSED_CHECKS = 2

/** Whether the landing tab of `session` is open: it holds the session's lock. */
async function landingTabOpen(session: string): Promise<boolean> {
  const { held = [] } = await navigator.locks.query()
  return held.some((lock) => lock.name === demoSessionLockName(session))
}

/** Until stopped: once the landing tab is closed, the screen says so. */
function sayWhenLandingCloses(session: string): () => void {
  let missed = 0
  let watching = true
  const timer = setInterval(async () => {
    missed = (await landingTabOpen(session)) ? 0 : missed + 1
    if (watching && missed === MISSED_CHECKS) {
      showLoadingNotice(
        startupText('demoClosed'),
        startupText('demoClosedHint'),
      )
    }
  }, CHECK_MS)
  return () => {
    watching = false
    clearInterval(timer)
  }
}

/**
 * The screen opened in a tab of its own (the landing's church screen,
 * clicked): it joins its landing tab's demo on their channel, and starts
 * over each time that demo's server goes (the landing reloaded, or its demo
 * reset), to join the next one. While no demo answers and the landing tab
 * is closed, it says so on black.
 */
export async function joinDemoSession(session: string): Promise<OpenerServer> {
  const stopWatching = sayWhenLandingCloses(session)
  const server = await followServer(demoChannelName(session), () =>
    window.location.reload(),
  )
  stopWatching()
  return server
}
