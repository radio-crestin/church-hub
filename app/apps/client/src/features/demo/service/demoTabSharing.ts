import { type TabSharing, tabsCanShare } from '~/features/browser-server'
import { demoChannelName, readDemoSession } from '../demoSession'

/**
 * A landing tab's demo serves the other tabs of its session (its screen,
 * opened in a tab of its own) on their channel. None for the demo on its
 * own, or where tabs can't share a server.
 */
export function demoTabSharing(): TabSharing | undefined {
  const session = readDemoSession()
  if (!session || !tabsCanShare()) return undefined
  return {
    channel: demoChannelName(session),
    leader: crypto.randomUUID(),
    takeover: false,
  }
}
