import { WEB_APP_API_ORIGIN } from '~/config'
import { setAppRuntime } from '~/features/app-runtime/service/appRuntime'
import { followChurchPc } from '~/features/app-runtime/service/followChurchPc'
import { setPcSearch } from '~/features/app-runtime/service/pcSearch'
import { watchHands } from '~/features/app-runtime/service/untilHandsFree'
import {
  type BrowserServer,
  openSharedServer,
  type SharedServer,
  type SharedServerEvents,
  type StartMessage,
} from '~/features/browser-server'
import { installTunnel, isTunnelInUse } from '~/features/remote-access'
import type { Tunnel } from '~/features/remote-access/tunnel/createTunnel'
import { hostScreensInBrowser } from '~/features/screen-links/service/screenHost'
import { setStoredUserToken } from '~/service/api-url'
import { createLogger } from '~/utils/logger'
import type { ChurchBinding } from './churchBinding'
import { churchServerRole } from './churchServer'
import type { PcConnection } from './connectToPc'
import { leaveOwnCopy } from './leaveOwnCopy'

const logger = createLogger('public-app')

interface OpenChurch {
  church: ChurchBinding
  /** What starts the church's server on this device (churchStart). */
  start: StartMessage
  /** The search for the church computer, begun already. */
  firstLook: Promise<PcConnection | null>
  events: Pick<SharedServerEvents, 'onStep' | 'onRevoked' | 'onWaiting'>
  /** Either is ready: called before the app signs in there. */
  onReady?: () => void
  /** The app's traffic goes to the computer from now on, and where once it is gone. */
  useComputer: (tunnel: Tunnel, church: ChurchBinding) => void
  /** The copy on this device opens by itself from now on. */
  onOwnCopy?: () => void
  /** Whether the app would rather stay on `ownCopy`, the computer found by itself. */
  staysHere?: (ownCopy: SharedServer) => Promise<boolean>
}

/**
 * The program selected before the app moved here stays selected. Loaded
 * apart: the web app's entry goes without it.
 */
async function adoptProgram(): Promise<void> {
  try {
    const { adoptSelectedProgram } = await import(
      '~/features/schedules/service/selectedSchedule'
    )
    await adoptSelectedProgram()
  } catch (error) {
    logger.warn('The selected program was not found here', error)
  }
}

/** What the search finds, as a server to open the app on; it fails finding nothing. */
async function foundPc(look: Promise<PcConnection | null>) {
  const pc = await look
  if (!pc) throw new Error('The church computer does not answer')
  return pc
}

/** The app on the church computer, signed in there. */
export async function enterChurchPc(
  { tunnel, userToken }: PcConnection,
  church: ChurchBinding,
  useComputer: OpenChurch['useComputer'],
): Promise<void> {
  setAppRuntime('churchPc')
  setPcSearch('found')
  setStoredUserToken(userToken)
  useComputer(tunnel, church)
  await adoptProgram()
}

/** The app on this device's own copy of the church. */
async function enterOwnCopy({ tunnel, userToken }: SharedServer) {
  setAppRuntime('browser')
  setStoredUserToken(userToken)
  installTunnel(tunnel, WEB_APP_API_ORIGIN)
  tunnel.onClose(() => {
    if (isTunnelInUse(tunnel)) window.location.reload()
  })
  hostScreensInBrowser()
  await adoptProgram()
}

/**
 * Opens the church on whichever is ready first: its own server and copy on
 * this device, or its computer. Nothing waits for the computer: on the
 * device's copy it is looked for behind the app, which then moves to it by
 * itself (followChurchPc). Resolves once the app may show; rejects when
 * neither opens.
 */
export async function openChurchHere({
  church,
  start,
  firstLook,
  events,
  onReady = () => {},
  useComputer,
  onOwnCopy = () => {},
  staysHere = async () => false,
}: OpenChurch): Promise<void> {
  watchHands()
  setPcSearch('looking')
  const { onLead, onStepDown } = churchServerRole(church)
  /** The church's server, while this page runs it (another tab may). */
  let running: BrowserServer | null = null
  let following: ReturnType<typeof followChurchPc> | null = null

  const opening = openSharedServer(start, {
    ...events,
    onPcLive: () => following?.lookNow(),
    onLead: (server) => {
      running = server
      onLead(server)
    },
    onStepDown: () => {
      running = null
      onStepDown()
    },
  })
  const sendUnsent = async () => (running ? running.sendUnsent() : true)
  const leave = async () => {
    try {
      const server = await opening
      // The computer shows the church's screens and speaks for it from now on.
      onStepDown()
      await leaveOwnCopy(server, sendUnsent, onOwnCopy)
    } catch (error) {
      logger.warn('The copy on this device was not left cleanly', error)
    }
  }

  const first = await Promise.any([foundPc(firstLook), opening]).catch(
    (error: AggregateError) => {
      // Why the copy here didn't open: the computer only didn't answer.
      throw error.errors.at(-1)
    },
  )
  onReady()
  if (!('leave' in first)) {
    await enterChurchPc(first, church, useComputer)
    void leave()
    return
  }

  await enterOwnCopy(first)
  onOwnCopy()
  // Changed before this start with no internet: it doesn't keep the app
  // here, the copy goes on sending it behind (leaveOwnCopy).
  const sentBefore = sendUnsent()
  following = followChurchPc({
    church,
    firstLook,
    staysHere: () => staysHere(first),
    move: async (pc, now) => {
      const { moveToChurchPc } = await import(
        '~/features/app-runtime/service/moveToChurchPc'
      )
      const moved = await moveToChurchPc({
        pc,
        sendUnsent: async () => (await sendUnsent()) || !(await sentBefore),
        enter: () => enterChurchPc(pc, now, useComputer),
      })
      if (moved) void leave()
      return moved
    },
  })
}
