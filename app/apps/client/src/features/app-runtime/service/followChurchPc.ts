import type { ChurchBinding } from '~/features/public-app/service/churchBinding'
import { pcLetsIn } from '~/features/public-app/service/connectToPc'
import { pageChurch } from '~/features/public-app/service/pageChurch'
import { roomAnnounced } from '~/features/remote-access'
import { createLogger } from '~/utils/logger'
import { startOverOnPc } from './startOver'

const logger = createLogger('app-runtime')

/** Whether the church computer is on is asked this often, while shown. */
const LOOK_EVERY_MS = 20_000
/** On, but no way to it from here: tried again only after this. */
const NO_WAY_MS = 3 * 60 * 1000

/** Looks for the church computer on this page; null where nothing follows it. */
let lookForPc: (() => Promise<boolean>) | null = null

/**
 * Watches for the church computer while the phone runs its own copy of the
 * church. Once it lets the phone in, what was changed here and not sent
 * yet goes up (`sendUnsent`), then the page starts over on the computer,
 * where the user is (startOver). Something that can't be sent yet keeps
 * the phone here until it can: nothing is left behind. `lookNow`: the
 * church's live stream says the computer is on.
 */
export function followChurchPc(
  church: ChurchBinding,
  sendUnsent: () => Promise<boolean>,
): { lookNow: () => void } {
  let looking: Promise<boolean> | null = null
  let noWayUntil = 0

  const move = async (): Promise<boolean> => {
    const current = pageChurch() ?? church
    const { pcSignalId, relayUrl } = current
    if (!pcSignalId || !(await roomAnnounced(relayUrl, pcSignalId))) {
      return false
    }
    if (!(await pcLetsIn(current))) {
      noWayUntil = Date.now() + NO_WAY_MS
      return false
    }
    logger.info('The church computer is on: moving to it')
    return startOverOnPc(sendUnsent)
  }
  const look = () => {
    looking ??= move().finally(() => {
      looking = null
    })
    return looking
  }
  const lookNow = () => {
    if (document.visibilityState !== 'visible' || Date.now() < noWayUntil)
      return
    look().catch((error) =>
      logger.warn('Could not look for the church computer', error),
    )
  }
  lookForPc = look
  setInterval(lookNow, LOOK_EVERY_MS)
  document.addEventListener('visibilitychange', lookNow)
  window.addEventListener('online', lookNow)
  return { lookNow }
}

/** The church computer, looked for now (the user asked); null when this page doesn't follow it. */
export const lookForChurchPc = (): Promise<boolean> | null =>
  lookForPc?.() ?? null
