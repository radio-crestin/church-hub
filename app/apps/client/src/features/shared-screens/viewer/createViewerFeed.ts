import { createLogger } from '~/utils/logger'
import { createBlobStore } from './blobStore'
import type { WatchTarget } from './parseWatchUrl'
import { toFrame, type ViewerFrame } from './toFrame'
import type { EndReason, Transport, TransportEvents } from './transport'
import { type DirectTransport, watchDirect } from './watchDirect'
import { watchRelay } from './watchRelay'
import type { SharedScreenSnapshot } from '../types'

const logger = createLogger('shared-screens:feed')

/** A drop shows as "reconnecting" only past this: short ones pass unseen. */
const RECONNECT_GRACE_MS = 3000
/** A room on the relay (churchhub-backend signal SECRET_PATTERN). */
const ROOM = /^[A-Za-z0-9_-]{16,128}$/

export interface FeedState {
  /** connecting: nothing shown yet; reconnecting: the last frame stays meanwhile. */
  status: 'connecting' | 'live' | 'reconnecting' | 'ended'
  endReason: EndReason | null
  frame: ViewerFrame | null
  /** Which way frames come now. */
  via: 'relay' | 'direct' | null
}

export interface ViewerFeed {
  /** A channel for the share's video, straight from the PC; null via the relay. */
  openVideo: () => RTCDataChannel | null
  stop: () => void
}

/**
 * A shared screen's live frames, for its viewer page: directly from the
 * church PC when it takes this viewer, else through the relay (only one at
 * a time). The PC's room comes with the first snapshot (or in a link made
 * before short ones), so the relay starts and the PC is tried from then on.
 * Snapshots are whole and ordered (the PC's run, then its count), so an
 * older one arriving late is dropped and a viewer back from a drop draws
 * the newest at once, from the blobs it holds.
 */
export function createViewerFeed(
  target: WatchTarget,
  onState: (state: FeedState) => void,
): ViewerFeed {
  const blobs = createBlobStore(
    (hash) => `${target.relay}/shared-screens/${target.channel}/blobs/${hash}`,
  )
  let state: FeedState = {
    status: 'connecting',
    endReason: null,
    frame: null,
    via: null,
  }
  const set = (patch: Partial<FeedState>) => {
    state = { ...state, ...patch }
    onState(state)
  }
  let newest: { epoch: string; seq: number } | null = null
  let relayUp = false
  let directUp = false
  let relay: Transport | null = null
  let direct: DirectTransport | null = null
  let grace: ReturnType<typeof setTimeout> | undefined
  /** The page left: nothing starts any more. */
  let stopped = false

  const ended = () => state.status === 'ended'

  const showLink = () => {
    clearTimeout(grace)
    if (ended()) return
    const via = directUp ? 'direct' : relayUp ? 'relay' : state.via
    if (via !== state.via) set({ via })
    if (relayUp || directUp) {
      if (state.status === 'reconnecting' && state.frame)
        set({ status: 'live' })
      return
    }
    grace = setTimeout(() => {
      if (!ended() && state.frame) set({ status: 'reconnecting' })
    }, RECONNECT_GRACE_MS)
  }

  const apply = async (snapshot: SharedScreenSnapshot) => {
    try {
      const frame = await toFrame(snapshot, blobs)
      // A newer snapshot came while this one's blobs did: it wins.
      if (
        ended() ||
        newest?.seq !== snapshot.seq ||
        newest.epoch !== snapshot.epoch
      )
        return
      set({ status: 'live', frame })
      void blobs.preload(snapshot.preload)
      for (const url of snapshot.media) {
        void fetch(url, { mode: 'no-cors' }).catch(() => {})
      }
    } catch (error) {
      logger.warn('Snapshot not drawn', error)
    }
  }

  const receive = (snapshot: SharedScreenSnapshot) => {
    if (ended()) return
    watchPc(snapshot.room)
    for (const [hash, text] of Object.entries(snapshot.inline ?? {})) {
      blobs.put(hash, text)
    }
    const isNewer =
      !newest || snapshot.epoch !== newest.epoch || snapshot.seq > newest.seq
    if (!isNewer) return
    newest = { epoch: snapshot.epoch, seq: snapshot.seq }
    void apply(snapshot)
  }

  const end = (reason: EndReason) => {
    if (ended()) return
    clearTimeout(grace)
    relay?.stop()
    direct?.stop()
    set({ status: 'ended', endReason: reason })
  }

  const relayEvents: TransportEvents = {
    onSnapshot: receive,
    onEnd: end,
    onUp: () => {
      relayUp = true
      showLink()
    },
    onDown: () => {
      relayUp = false
      showLink()
    },
  }
  const startRelay = () => {
    relay ??= watchRelay(target, relayEvents)
  }
  const stopRelay = () => {
    relay?.stop()
    relay = null
    relayUp = false
  }

  const directEvents = {
    onSnapshot: receive,
    onBlob: blobs.put,
    onEnd: end,
    // Straight from the PC: the relay's copy is not needed meanwhile.
    onUp: () => {
      directUp = true
      stopRelay()
      showLink()
    },
    onDown: () => {
      directUp = false
      if (!ended()) startRelay()
      showLink()
    },
  }
  /** Tries the PC directly, once its room is known. */
  function watchPc(room: string | null | undefined) {
    if (direct || stopped || ended() || !room || !ROOM.test(room)) return
    direct = watchDirect(
      { relay: target.relay, room, channel: target.channel },
      directEvents,
      blobs.held,
    )
  }

  startRelay()
  watchPc(target.room)

  const wake = () => {
    relay?.wake()
    direct?.wake()
  }
  const wakeWhenShown = () => {
    if (document.visibilityState === 'visible') wake()
  }
  window.addEventListener('online', wake)
  document.addEventListener('visibilitychange', wakeWhenShown)

  return {
    openVideo: () => (directUp ? (direct?.openVideo() ?? null) : null),
    stop: () => {
      stopped = true
      clearTimeout(grace)
      relay?.stop()
      direct?.stop()
      window.removeEventListener('online', wake)
      document.removeEventListener('visibilitychange', wakeWhenShown)
    },
  }
}
