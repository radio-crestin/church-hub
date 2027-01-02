import type { PcConnection } from '~/features/public-app/service/connectToPc'
import { whenLoadingScreenGone } from '~/features/startup/whenLoadingScreenGone'
import { queryClient } from '~/provider/QueryClientProvider'
import { createLogger } from '~/utils/logger'
import { settleWithin } from '~/utils/settleWithin'
import { changeServer } from './changeServer'
import { serverStateSettled } from './serverChange'
import { handsAreFree, untilHandsFree } from './untilHandsFree'

const logger = createLogger('app-runtime')

/** What was just saved here reaches this device's server well within this. */
const SAVED_MS = 10_000
const CHECK_MS = 100

/** Resolves once nothing saved on the page is still on its way, or `signal` ends the wait. */
async function saved(signal: AbortSignal): Promise<void> {
  await serverStateSettled()
  while (queryClient.isMutating() > 0 && !signal.aborted) {
    await new Promise((resolve) => setTimeout(resolve, CHECK_MS))
  }
}

interface Move {
  pc: PcConnection
  /** Sends the church what was changed here; false: something can't go yet. */
  sendUnsent: () => Promise<boolean>
  /** Puts the app on the computer, nothing of it running meanwhile. */
  enter: () => Promise<void>
}

/**
 * Moves the app from this device's own copy of the church to the computer,
 * which answers now, where the user is: once their hands are free and what
 * they changed here is sent. False: the computer went meanwhile, or
 * something can't be sent yet, so the app stays.
 */
export async function moveToChurchPc({
  pc,
  sendUnsent,
  enter,
}: Move): Promise<boolean> {
  const gone = new AbortController()
  pc.tunnel.onClose(() => gone.abort())
  await whenLoadingScreenGone()
  for (;;) {
    await untilHandsFree(gone.signal)
    if (gone.signal.aborted) return false
    const inTime = AbortSignal.timeout(SAVED_MS)
    await settleWithin(saved(inTime), SAVED_MS, undefined)
    if (inTime.aborted || !(await sendUnsent())) return false
    if (gone.signal.aborted) return false
    // Sending took a moment: the user may be at it again.
    if (handsAreFree({ ignoreOpen: true })) break
  }
  logger.info('Moving to the church computer')
  await changeServer(enter)
  return true
}
