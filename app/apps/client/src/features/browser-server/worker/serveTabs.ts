import type { ServerEvent, TabMessage, TabSharing } from './protocol'
import { leaderLockName, tabLockName } from './serverNames'
import {
  createTunnelSession,
  pageLink,
  type TunnelTarget,
} from '../../../../../server/src/service/remote-access/tunnelSession'

/** A tab's tunnel session, and its id: a newer one for the same tab replaces it. */
interface Session {
  id: string
  tunnel: ReturnType<typeof createTunnelSession>
}

/** Resolves once this worker holds `name`, which it keeps for its life. */
const holdForLife = (name: string) =>
  new Promise<void>((held) => {
    void navigator.locks.request(name, () => {
      held()
      return new Promise<never>(() => {})
    })
  })

/**
 * The server's worker serves the browser's other tabs of its database
 * over their BroadcastChannel: each tab that says hello gets a tunnel
 * session of its own, as the page running it has, ended once the tab goes
 * (its lock frees) or says bye. Every message names its session, so one
 * meant for a session that ended is never taken for a newer one: its tab
 * hears it is gone and says hello again. While the worker
 * lives it holds the leader's lock, so the tabs learn the moment it goes,
 * and it answers their pings. What the server tells its page
 * (`announce`) every tab hears too.
 */
export async function serveTabs({ channel: name, leader }: TabSharing) {
  await holdForLife(leaderLockName(leader))
  const channel = new BroadcastChannel(name)
  const post = (message: TabMessage) => channel.postMessage(message)
  const sessions = new Map<string, Session>()
  const watched = new Set<string>()
  /** Tabs that said hello before the server was ready. */
  const waiting = new Set<string>()
  let serving: { target: TunnelTarget; userToken: string } | null = null

  const end = (tab: string) => {
    sessions.get(tab)?.tunnel.close()
    sessions.delete(tab)
  }
  const current = (tab: string, session: string) =>
    sessions.get(tab)?.id === session ? sessions.get(tab) : undefined

  /** Ends the tab's session once the tab is gone, however it went. */
  const watch = (tab: string) => {
    if (watched.has(tab)) return
    watched.add(tab)
    void navigator.locks.request(tabLockName(tab), () => {
      watched.delete(tab)
      end(tab)
    })
  }

  const openSession = (tab: string, target: TunnelTarget): string => {
    const session = crypto.randomUUID()
    const send = (text: string) =>
      post({ type: 'toTab', leader, tab, session, text })
    sessions.set(tab, {
      id: session,
      tunnel: createTunnelSession(pageLink(send), target),
    })
    return session
  }

  /**
   * Gives the tab its session. A hello said twice (one while the server
   * started, one on its 'ready') keeps the session the tab has: what it
   * asks there meanwhile is answered. A tab that leaves says bye first.
   */
  const welcome = (tab: string) => {
    if (!serving) {
      waiting.add(tab)
      return
    }
    const session = sessions.get(tab)?.id ?? openSession(tab, serving.target)
    post({
      type: 'welcome',
      leader,
      tab,
      session,
      userToken: serving.userToken,
    })
    watch(tab)
  }

  channel.onmessage = (event: MessageEvent<TabMessage>) => {
    const message = event.data
    if (message.type === 'hello') welcome(message.tab)
    else if (message.type === 'toLeader' && message.leader === leader) {
      const { tab, session } = message
      const open = current(tab, session)
      if (open) open.tunnel.receive(message.text)
      else post({ type: 'gone', leader, tab, session })
    } else if (message.type === 'bye' && message.leader === leader) {
      if (current(message.tab, message.session)) end(message.tab)
    } else if (message.type === 'ping' && message.leader === leader) {
      post({ type: 'pong', leader, tab: message.tab, id: message.id })
    }
  }

  return {
    announce: (event: ServerEvent) => post({ type: 'event', leader, event }),
    /** The server is ready: every tab that asked, and asks, gets a session. */
    serve(target: TunnelTarget, userToken: string) {
      serving = { target, userToken }
      post({ type: 'ready', leader })
      for (const tab of waiting) welcome(tab)
      waiting.clear()
    },
  }
}
