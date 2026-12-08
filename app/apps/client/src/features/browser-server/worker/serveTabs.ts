import type { ServerEvent, TabMessage, TabSharing } from './protocol'
import { leaderLockName, tabLockName } from './serverNames'
import {
  createTunnelSession,
  type TunnelTarget,
} from '../../../../../server/src/service/remote-access/tunnelSession'

type Session = ReturnType<typeof createTunnelSession>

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
 * (its lock frees) or says bye. While the worker lives it holds the
 * leader's lock, so the tabs learn the moment it goes. What the server
 * tells its page (`announce`) every tab hears too.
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
    sessions.get(tab)?.close()
    sessions.delete(tab)
  }

  /** Ends the tab's session once the tab is gone, however it went. */
  const watch = (tab: string) => {
    if (watched.has(tab)) return
    watched.add(tab)
    void navigator.locks.request(tabLockName(tab), () => {
      watched.delete(tab)
      end(tab)
    })
  }

  const welcome = (tab: string) => {
    if (!serving) {
      waiting.add(tab)
      return
    }
    end(tab)
    const send = (text: string) => post({ type: 'toTab', leader, tab, text })
    sessions.set(tab, createTunnelSession(send, serving.target))
    post({ type: 'welcome', leader, tab, userToken: serving.userToken })
    watch(tab)
  }

  channel.onmessage = (event: MessageEvent<TabMessage>) => {
    const message = event.data
    if (message.type === 'hello') welcome(message.tab)
    else if (message.type === 'toLeader' && message.leader === leader) {
      sessions.get(message.tab)?.receive(message.text)
    } else if (message.type === 'bye' && message.leader === leader) {
      end(message.tab)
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
