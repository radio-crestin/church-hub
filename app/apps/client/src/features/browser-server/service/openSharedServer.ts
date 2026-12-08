import type { Tunnel } from '~/features/remote-access/tunnel/createTunnel'
import { createLogger } from '~/utils/logger'
import { createHandoverTunnel } from './handoverTunnel'
import { hiddenTabsSleep } from './hiddenTabsSleep'
import { type HeldLock, requestLock, tabsCanShare } from './requestLock'
import { answerHere, setServerTabAsker } from './serverTab'
import { type BrowserServer, startBrowserServer } from './startBrowserServer'
import { openTabChannel, type TabChannel } from './tabChannel'
import { tabTunnel } from './tabTunnel'
import type { BootStep, StartMessage } from '../worker/protocol'
import {
  databaseKey,
  leaderLockName,
  serverLockName,
  tabLockName,
  tabsChannelName,
} from '../worker/serverNames'

const logger = createLogger('browser-server')

/** No server answered a tab by then: the tab running it may be asleep. */
const WAITING_MS = 4000
/** A tab that handed the server over lets its lock go past this, unclaimed. */
const CLAIM_MS = 5000
/** A tab asking the server's tab to do something gives up past this. */
const ASK_MS = 10_000

export interface SharedServer {
  /** The app's tunnel: to this tab's server, or another tab's. */
  tunnel: Tunnel
  /** Whom the page signs in as (X-User-Auth). */
  userToken: string
}

export interface SharedServerEvents {
  onStep: (step: BootStep) => void
  onRevoked: () => void
  onPcLive: () => void
  /** This tab runs the server from now on: as it starts, or taking it over. */
  onLead: (server: BrowserServer) => void
  /** This tab stops running it: a visible tab takes it over. */
  onStepDown: () => void
  /** No server answered yet: the tab running it may be asleep. */
  onWaiting: () => void
}

type Role =
  | { role: 'leader'; leader: string; server: BrowserServer; lock: HeldLock }
  | {
      role: 'follower'
      leader: string
      tunnel: Tunnel
      deliver: (text: string) => void
    }
  | { role: 'none' }

const sleep = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms))

/** A browser whose tabs can't share a server: this tab runs its own. */
async function runAlone(
  start: StartMessage,
  events: SharedServerEvents,
): Promise<SharedServer> {
  const server = await startBrowserServer(
    start,
    events.onStep,
    events.onRevoked,
    events.onPcLive,
  )
  setServerTabAsker(answerHere)
  events.onLead(server)
  return { tunnel: server.tunnel, userToken: server.userToken }
}

/**
 * Opens the database's server for this tab, shared by every tab of this
 * browser on the same database (a church's, or the guest's). One tab runs
 * it, the one holding the database's Web Lock; the others reach it over
 * their BroadcastChannel, in a session of their own, and hear what it
 * tells its page. When that tab goes, the next in line starts the server
 * from the same database and the others move to it; on a phone, the tab
 * the user looks at takes it over from a hidden one (hiddenTabsSleep).
 * The app's tunnel stays the same throughout: what it asks while the
 * server moves waits for it. A browser without Web Locks or
 * BroadcastChannel runs it in one tab only (OtherTabError in another).
 */
export function openSharedServer(
  start: StartMessage,
  events: SharedServerEvents,
): Promise<SharedServer> {
  if (!tabsCanShare()) return runAlone(start, events)
  return new Promise((resolve, reject) => {
    shareWithTabs(start, events, resolve, reject).catch(reject)
  })
}

async function shareWithTabs(
  start: StartMessage,
  events: SharedServerEvents,
  resolve: (server: SharedServer) => void,
  reject: (error: unknown) => void,
): Promise<void> {
  const key = databaseKey(start)
  const lockName = serverLockName(key)
  const channelName = tabsChannelName(key)
  const tab = crypto.randomUUID()
  // Held for the page's life: the server ends this tab's session once it goes.
  await requestLock(tabLockName(tab))
  const channel: TabChannel = openTabChannel(channelName)
  const handover = createHandoverTunnel()
  const sleeps = hiddenTabsSleep()
  let state: Role = { role: 'none' }
  /** The leader id this tab's own worker answers as. */
  let ownLeader: string | null = null
  let opened = false
  let heard = false
  let handingOver = false
  let queued: AbortController | null = null

  const open = (userToken: string) => {
    if (opened) return
    opened = true
    resolve({ tunnel: handover.tunnel, userToken })
  }

  const sayHello = () => channel.post({ type: 'hello', tab })

  /** Stops using another tab's server. */
  const leaveLeader = () => {
    if (state.role !== 'follower') return
    const { tunnel } = state
    state = { role: 'none' }
    handover.detach()
    tunnel.close()
  }

  const lead = async (lock: HeldLock) => {
    queued?.abort()
    queued = null
    leaveLeader()
    const leader = crypto.randomUUID()
    ownLeader = leader
    try {
      const server = await startBrowserServer(
        { ...start, tabs: { channel: channelName, leader } },
        (step) => !opened && events.onStep(step),
        events.onRevoked,
        events.onPcLive,
      )
      state = { role: 'leader', leader, server, lock }
      handover.use(server.tunnel)
      // The worker failed under the page: it starts again.
      server.tunnel.onClose(() => {
        if (state.role === 'leader' && state.server === server) {
          logger.warn('The server stopped under this tab: starting again')
          window.location.reload()
        }
      })
      events.onLead(server)
      open(server.userToken)
    } catch (error) {
      lock.release()
      if (!opened) return reject(error)
      logger.error('Taking the server over failed', error)
      window.location.reload()
    }
  }

  /** Waits its turn to run the server: the tab running it goes, or lets it go. */
  const queueToLead = () => {
    queued = new AbortController()
    void requestLock(lockName, { signal: queued.signal }).then(
      (lock) => lock && lead(lock),
    )
  }

  /** A follower on a phone asks a hidden server's tab to hand it over. */
  const claimIfVisible = () => {
    if (!sleeps || state.role !== 'follower') return
    if (document.visibilityState === 'visible') {
      channel.post({ type: 'claim', tab })
    }
  }

  /** The server's tab went: this one waits for the next, or runs it, its turn come. */
  const watchLeader = (leader: string) => {
    void navigator.locks.request(leaderLockName(leader), () => {
      if (state.role !== 'follower' || state.leader !== leader) return
      leaveLeader()
      sayHello()
    })
  }

  /** Stops the server for the tab that claimed it, which starts it. */
  const handOver = async (
    leading: Extract<Role, { role: 'leader' }>,
    claimer: string,
  ) => {
    handingOver = true
    state = { role: 'none' }
    handover.detach()
    events.onStepDown()
    await leading.server.stop()
    channel.post({ type: 'released', leader: leading.leader, tab: claimer })
    const stolen = await Promise.race([
      leading.lock.lost.then(() => true),
      sleep(CLAIM_MS).then(() => false),
    ])
    if (!stolen) leading.lock.release()
    handingOver = false
    queueToLead()
  }

  channel.on('welcome', ({ leader, tab: to, userToken }) => {
    if (to !== tab || state.role === 'leader' || leader === ownLeader) return
    leaveLeader()
    heard = true
    const link = tabTunnel(channel, tab, leader)
    state = { role: 'follower', leader, ...link }
    handover.use(link.tunnel)
    watchLeader(leader)
    open(userToken)
    claimIfVisible()
  })
  channel.on('toTab', ({ leader, tab: to, text }) => {
    if (to !== tab || state.role !== 'follower' || state.leader !== leader) {
      return
    }
    state.deliver(text)
  })
  channel.on('ready', ({ leader }) => {
    if (leader === ownLeader || state.role === 'leader') return
    heard = true
    if (state.role === 'follower' && state.leader === leader) return
    leaveLeader()
    sayHello()
  })
  channel.on('event', ({ leader, event }) => {
    if (leader === ownLeader || state.role === 'leader') return
    heard = true
    if (event.type === 'progress' && !opened) events.onStep(event.step)
    if (event.type === 'revoked') events.onRevoked()
    if (event.type === 'pcLive') events.onPcLive()
  })
  channel.on('claim', ({ tab: claimer }) => {
    if (state.role !== 'leader' || handingOver) return
    if (document.visibilityState !== 'hidden') return
    void handOver(state, claimer)
  })
  channel.on('released', ({ tab: to }) => {
    if (to !== tab || state.role === 'leader') return
    void requestLock(lockName, { steal: true }).then(
      (lock) => lock && lead(lock),
    )
  })

  let asked = 0
  const answers = new Map<
    number,
    (answer: { value?: unknown; error?: string }) => void
  >()
  setServerTabAsker((kind) => {
    if (state.role === 'leader') return answerHere(kind)
    const id = ++asked
    return new Promise((done, fail) => {
      const timer = setTimeout(() => {
        answers.delete(id)
        fail(new Error(`No tab answered ${kind}`))
      }, ASK_MS)
      answers.set(id, ({ value, error }) => {
        clearTimeout(timer)
        if (error) fail(new Error(error))
        else done(value)
      })
      channel.post({ type: 'ask', tab, id, kind })
    })
  })
  channel.on('ask', ({ tab: from, id, kind }) => {
    if (state.role !== 'leader') return
    answerHere(kind).then(
      (value) => channel.post({ type: 'answer', tab: from, id, value }),
      (error) =>
        channel.post({ type: 'answer', tab: from, id, error: String(error) }),
    )
  })
  channel.on('answer', ({ tab: to, id, value, error }) => {
    if (to !== tab) return
    answers.get(id)?.({ value, error })
    answers.delete(id)
  })

  document.addEventListener('visibilitychange', claimIfVisible)
  // Back from the back/forward cache, its server gone: it starts again.
  window.addEventListener('pageshow', (event) => {
    if (!event.persisted) return
    logger.warn('Back from the back/forward cache: starting again')
    window.location.reload()
  })

  const lock = await requestLock(lockName, { ifAvailable: true })
  if (lock) return lead(lock)
  queueToLead()
  sayHello()
  setTimeout(() => {
    if (!opened && !heard) events.onWaiting()
  }, WAITING_MS)
}
