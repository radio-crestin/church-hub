import { requestLock } from './requestLock'
import type { OpenerServer } from './shareServer'
import { openTabChannel } from './tabChannel'
import { tabTunnel } from './tabTunnel'
import { leaderLockName, tabLockName } from '../worker/serverNames'

/**
 * A page reaches the server another tab runs and serves on `channelName`
 * (serveTabs), in a session of its own, and never runs one itself: it says
 * hello until a server welcomes it (one still starting answers once it is
 * ready). `onGone`: that server's worker ended (its tab closed or
 * reloaded), or it ended this page's session.
 */
export async function followServer(
  channelName: string,
  onGone: () => void,
): Promise<OpenerServer> {
  const tab = crypto.randomUUID()
  // Held for the page's life: the server ends this page's session once it goes.
  await requestLock(tabLockName(tab))
  const channel = openTabChannel(channelName)
  const sayHello = () => channel.post({ type: 'hello', tab })
  let joined: { session: string; deliver: (text: string) => void } | null = null

  return new Promise((resolve) => {
    channel.on('welcome', ({ leader, tab: to, session, userToken }) => {
      // A hello said twice is welcomed twice, to the same session.
      if (to !== tab || joined) return
      const link = tabTunnel(channel, tab, leader, session)
      joined = { session, deliver: link.deliver }
      void navigator.locks.request(leaderLockName(leader), onGone)
      resolve({ tunnel: link.tunnel, userToken })
    })
    channel.on('toTab', ({ tab: to, session, text }) => {
      if (to === tab && joined?.session === session) joined.deliver(text)
    })
    channel.on('gone', ({ tab: to, session }) => {
      if (to === tab && joined?.session === session) onGone()
    })
    // A server just started: the pages waiting for one say hello.
    channel.on('ready', () => {
      if (!joined) sayHello()
    })
    sayHello()
  })
}
