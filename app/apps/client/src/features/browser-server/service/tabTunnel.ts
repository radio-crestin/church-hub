import {
  createTunnel,
  type TunnelChannel,
} from '~/features/remote-access/tunnel/createTunnel'
import type { TabChannel } from './tabChannel'

/**
 * A tab's tunnel to the server another tab of this browser runs, over
 * their channel: the server's worker answers it as its own page's. Closing
 * it says bye, so the server ends the tab's session.
 */
export function tabTunnel(channel: TabChannel, tab: string, leader: string) {
  const link: TunnelChannel = {
    send: (text) => channel.post({ type: 'toLeader', leader, tab, text }),
    close: () => {
      channel.post({ type: 'bye', leader, tab })
      link.onclose?.(new Event('close'))
    },
    onmessage: null,
    onclose: null,
  }
  return {
    tunnel: createTunnel(link),
    /** What the server sent this tab. */
    deliver: (text: string) =>
      link.onmessage?.(new MessageEvent('message', { data: text })),
  }
}
