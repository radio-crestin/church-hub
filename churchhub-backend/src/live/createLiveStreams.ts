import { LIVE_MAX_STREAMS_PER_DEVICE } from './constants'

interface OpenStream {
  deviceId: string
  close: () => void
}

/**
 * Each church's open live streams in this process, by `peerId`, and which
 * device opened each. A device keeps a few at most: its newest stream
 * closes its oldest past the cap, so one device can't crowd out the
 * church's others, and a connection that died unnoticed never locks it out.
 */
export function createLiveStreams() {
  const churches = new Map<string, Map<string, OpenStream>>()
  return {
    /** Adds the stream; returns its removal (call when it ends). */
    open(churchId: string, deviceId: string, peerId: string, close: () => void): () => void {
      const streams = churches.get(churchId) ?? new Map<string, OpenStream>()
      churches.set(churchId, streams)
      const own = [...streams].filter(([, stream]) => stream.deviceId === deviceId)
      const surplus = own.length - LIVE_MAX_STREAMS_PER_DEVICE + 1
      for (const [oldestId, oldest] of own.slice(0, Math.max(0, surplus))) {
        streams.delete(oldestId)
        oldest.close()
      }
      streams.set(peerId, { deviceId, close })
      return () => {
        streams.delete(peerId)
        if (streams.size === 0) churches.delete(churchId)
      }
    },
    /** Ends the stream `peerId` (its device opened a newer one of its kind). */
    close(churchId: string, peerId: string): void {
      const streams = churches.get(churchId)
      const stream = streams?.get(peerId)
      streams?.delete(peerId)
      stream?.close()
    },
    /** Whether the church has a stream open here. */
    any(churchId: string): boolean {
      return churches.has(churchId)
    },
    /** Whether `peerId` is a stream the device opened, and still open. */
    owns(churchId: string, deviceId: string, peerId: string): boolean {
      return churches.get(churchId)?.get(peerId)?.deviceId === deviceId
    },
  }
}
