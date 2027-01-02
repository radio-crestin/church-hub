import type { Tunnel } from '~/features/remote-access/tunnel/createTunnel'

type Socket = ReturnType<Tunnel['openSocket']>
type Response = Awaited<ReturnType<Tunnel['request']>>

/**
 * A request no server answered by then ends (504), never hanging the page:
 * the server's tab asleep, or gone without a word.
 */
const REQUEST_MS = 120_000

const noAnswer = (): Response => ({
  status: 504,
  headers: [],
  body: new Uint8Array(),
})

/** `answer`, or a 504 once REQUEST_MS pass first. */
function withinTime(answer: Promise<Response>): Promise<Response> {
  return new Promise((resolve) => {
    const timer = setTimeout(() => resolve(noAnswer()), REQUEST_MS)
    void answer.then((response) => {
      clearTimeout(timer)
      resolve(response)
    })
  })
}

/**
 * The tunnel a tab's app keeps for its life while the server under it
 * moves between tabs: each request and WebSocket goes over the tunnel in
 * use now (`use`), and while there is none (`detach`: the server's tab
 * went, or handed it over) waits for the next. What was in flight on a
 * detached tunnel ends as it closes; the app's WebSockets open again, on
 * the next. A request unanswered past REQUEST_MS ends (504); one given up
 * while it waits (its `signal`) is never sent.
 */
export function createHandoverTunnel() {
  let current: Tunnel | null = null
  let waiting: Array<(tunnel: Tunnel) => void> = []
  const next = (): Promise<Tunnel> =>
    current
      ? Promise.resolve(current)
      : new Promise((resolve) => waiting.push(resolve))

  /** A WebSocket asked for while no tunnel is in use: opened on the next. */
  const openLater: Tunnel['openSocket'] = (path, events) => {
    let socket: Socket | null = null
    let closed = false
    void next().then((tunnel) => {
      if (!closed) socket = tunnel.openSocket(path, events)
    })
    return {
      send: (data) => socket?.send(data),
      close: () => {
        if (socket) return socket.close()
        if (closed) return
        closed = true
        queueMicrotask(events.onClose)
      },
    }
  }

  const tunnel: Tunnel = {
    request: (message, signal) =>
      withinTime(
        next().then((inUse) =>
          signal?.aborted ? noAnswer() : inUse.request(message),
        ),
      ),
    // It may change tunnels half way through one.
    takesUploads: () => false,
    openSocket: (path, events) =>
      current ? current.openSocket(path, events) : openLater(path, events),
    // It outlives every tunnel it carries: nothing to close.
    onClose: () => {},
    close: () => current?.close(),
  }

  return {
    tunnel,
    use(inUse: Tunnel): void {
      current = inUse
      for (const resolve of waiting) resolve(inUse)
      waiting = []
    },
    /** Stops using the tunnel in use; returns it, for the caller to close. */
    detach(): Tunnel | null {
      const detached = current
      current = null
      return detached
    },
  }
}
