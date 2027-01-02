import type { ChurchBinding } from '~/features/public-app/service/churchBinding'
import {
  type PcConnection,
  reachPc,
} from '~/features/public-app/service/connectToPc'
import { pageChurch } from '~/features/public-app/service/pageChurch'
import { roomAnnounced } from '~/features/remote-access'
import { createLogger } from '~/utils/logger'
import { setLookForPc, setPcSearch } from './pcSearch'

const logger = createLogger('app-runtime')

/** Whether the church computer is on is asked this often, while shown. */
const LOOK_EVERY_MS = 20_000
/** On, but no way to it from here: tried again only after this. */
const NO_WAY_MS = 3 * 60 * 1000

interface Follow {
  church: ChurchBinding
  /** The look that began as the app opened. */
  firstLook: Promise<PcConnection | null>
  /** Moves the app to the computer; false: not now, so the page stays. */
  move: (pc: PcConnection, church: ChurchBinding) => Promise<boolean>
  /** Whether the app would rather stay, unless it is asked to move. */
  staysHere?: () => Promise<boolean>
}

/**
 * Looks for the church computer behind the app while it runs on this
 * device's own copy of the church, and moves the app to it once it lets
 * this device in. `lookNow`: the church's live stream says the computer is
 * on.
 */
export function followChurchPc({
  church,
  firstLook,
  move,
  staysHere = async () => false,
}: Follow): { lookNow: () => void } {
  let looking: Promise<boolean> | null = null
  let noWayUntil = 0

  const moveTo = async (pc: PcConnection | null): Promise<boolean> => {
    if (!pc) return false
    logger.info('The church computer is on: moving to it')
    const moved = await move(pc, pageChurch() ?? church)
    if (moved) stop()
    else pc.tunnel.close()
    return moved
  }
  const findAgain = async (): Promise<boolean> => {
    const current = pageChurch() ?? church
    const { pcSignalId, relayUrl } = current
    if (!pcSignalId || !(await roomAnnounced(relayUrl, pcSignalId))) {
      return false
    }
    const pc = await reachPc(current)
    if (!pc) noWayUntil = Date.now() + NO_WAY_MS
    return moveTo(pc)
  }
  const look = (find = findAgain) => {
    looking ??= find()
      .catch((error) => {
        logger.warn('Could not look for the church computer', error)
        return false
      })
      .then((moved) => {
        looking = null
        setPcSearch(moved ? 'found' : 'notFound')
        return moved
      })
    return looking
  }
  const mayLook = () =>
    document.visibilityState === 'visible' && Date.now() >= noWayUntil
  const lookNow = () => {
    if (mayLook()) void look()
  }
  const lookByItself = async () => {
    if (mayLook() && !(await staysHere())) void look()
  }
  const timer = setInterval(lookByItself, LOOK_EVERY_MS)
  document.addEventListener('visibilitychange', lookByItself)
  window.addEventListener('online', lookByItself)
  const stop = () => {
    clearInterval(timer)
    document.removeEventListener('visibilitychange', lookByItself)
    window.removeEventListener('online', lookByItself)
    setLookForPc(null)
  }
  setLookForPc(() => look())
  void look(async () => {
    const pc = await firstLook
    if (!pc || !(await staysHere())) return moveTo(pc)
    pc.tunnel.close()
    return false
  })
  return { lookNow }
}
