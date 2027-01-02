import type { TabMessage } from '../worker/protocol'

type Type = TabMessage['type']
type Of<T extends Type> = Extract<TabMessage, { type: T }>

export interface TabChannel {
  post: (message: TabMessage) => void
  on: <T extends Type>(type: T, handler: (message: Of<T>) => void) => void
  /** Hears and says nothing any more. */
  close: () => void
}

/** The BroadcastChannel a database's tabs and its server's worker share. */
export function openTabChannel(name: string): TabChannel {
  const channel = new BroadcastChannel(name)
  let closed = false
  const handlers = new Map<Type, Array<(message: TabMessage) => void>>()
  channel.onmessage = (event: MessageEvent<TabMessage>) => {
    for (const handler of handlers.get(event.data.type) ?? []) {
      handler(event.data)
    }
  }
  return {
    post: (message) => {
      if (!closed) channel.postMessage(message)
    },
    close: () => {
      closed = true
      channel.close()
    },
    on: (type, handler) => {
      const list = handlers.get(type) ?? []
      list.push(handler as (message: TabMessage) => void)
      handlers.set(type, list)
    },
  }
}
