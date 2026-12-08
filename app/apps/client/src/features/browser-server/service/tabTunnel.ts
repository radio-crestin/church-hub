import {
  createTunnel,
  type TunnelChannel,
} from '~/features/remote-access/tunnel/createTunnel'
import type { TabChannel } from './tabChannel'

/**
 * A tab's tunnel to the server another tab of this browser runs, over
 * their channel, in its `session`: the server's worker answers it as its
 * own page's. Closing it says bye, so the server ends that session (never
 * a newer one of the same tab).
 */
export function tabTunnel(
  channel: TabChannel,
  tab: string,
  leader: string,
  session: string,
) {
  const link: TunnelChannel = {
    send: (text) =>
      channel.post({ type: 'toLeader', leader, tab, session, text }),
    close: () => {
      channel.post({ type: 'bye', leader, tab, session })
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
