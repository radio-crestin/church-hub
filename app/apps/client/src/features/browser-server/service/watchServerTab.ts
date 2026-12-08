import { setServerTabAsleep } from './serverTabAsleep'
import type { TabChannel } from './tabChannel'

/** How often a visible tab checks the server it uses still answers. */
const PING_MS = 4000

/**
 * While this tab is visible and uses another tab's server (`following`
 * names it), it pings that server; one ping unanswered by the next, the
 * server's tab is asleep (a phone put it in the background): the page
 * says so, and `onAsleep` runs each time (a phone asks for the server
 * again). An answer, or no server to follow, clears it.
 */
export function watchServerTab(
  channel: TabChannel,
  tab: string,
  following: () => string | null,
  onAsleep: () => void,
): void {
  let pinged: number | null = null
  let pings = 0
  channel.on('pong', ({ tab: to, id }) => {
    if (to !== tab || id !== pinged) return
    pinged = null
    setServerTabAsleep(false)
  })
  setInterval(() => {
    const leader = following()
    if (!leader) {
      pinged = null
      return setServerTabAsleep(false)
    }
    if (document.visibilityState !== 'visible') return
    if (pinged !== null) {
      setServerTabAsleep(true)
      onAsleep()
    }
    pinged = ++pings
    channel.post({ type: 'ping', leader, tab, id: pinged })
  }, PING_MS)
}
