import { applyLiveState } from './applyLiveState'
import { createLivePublisher, type PublishOutcome } from './createLivePublisher'
import {
  catchUp,
  catchUpMissed,
  followChangeNotices,
} from './followChangeNotices'
import { followLiveStream } from './followLiveStream'
import { holdLiveLease } from './holdLiveLease'
import { inOwnClock, withOwnClock } from './inOwnClock'
import { isLiveState } from './isLiveState'
import { liveHeaders } from './liveRequest'
import { isOwnLive, markOwnLive, setShownLive, shownLive } from './liveShown'
import type { LiveTarget } from './liveUrl'
import { sendLiveState } from './sendLiveState'
import { LIVE_STATE_MAX_AGE_MS, shouldAdoptLive } from './shouldAdoptLive'
import { shouldShowMeshLive } from './shouldShowMeshLive'
import { showsAnything } from './showsAnything'
import { toLiveState } from './toLiveState'
import type { LiveChange, LiveLease, LiveSnapshot, LiveState } from './types'
import { createLogger } from '../../utils/logger'
import { readInterruptedState } from '../interrupted-slide/interruptedRow'
import type { LiveMeshPort, MeshMessage, MeshPeer } from '../live-mesh/types'
import { getPresentationState } from '../presentation/presentation-state'
import type { ChangeNotice } from '../sync/cloud/committedChanges'

const logger = createLogger('live-sync')

export interface LiveSessionOptions {
  /** The church PC: it holds the lease, and never follows a browser's lead. */
  isPc: boolean
  /** A browser hears the PC took the live state: its page moves to the PC. */
  onPcLive: (lease: LiveLease | null) => void
  /**
   * The church's WebRTC mesh (live-mesh), when this device is in it: live
   * states and change notices go to the devices online at once, ahead of
   * the backend, which stays the truth.
   */
  mesh?: LiveMeshPort
}

type KnownState = Pick<LiveChange, 'seq' | 'id' | 'state'>

/**
 * A state shown from the mesh holds back the backend's older ones this long
 * at most; one the backend never takes (refused, or never sent there) then
 * gives way to what the backend has.
 */
const MESH_ECHO_MS = 2000

const keptInOwnClock = (snapshot: LiveSnapshot): LiveSnapshot => ({
  ...snapshot,
  state: snapshot.state && inOwnClock(snapshot.state, snapshot),
})

/**
 * This device's part in its church's live state (the backend's /live): it
 * publishes what its screens show, follows what the others publish (newest
 * `seq` wins), and on the PC holds the lease that makes it the one that
 * presents. One session per church identity (startLiveSync).
 */
export function createLiveSession(
  target: LiveTarget,
  options: LiveSessionOptions,
) {
  const abort = new AbortController()
  /** The newest state the backend confirmed, ours or another device's. */
  let confirmed: KnownState | null = null
  /** The church PC's lease, as the backend last told it: held until it says not. */
  let lease: LiveLease | null = null
  /**
   * A state shown from the mesh, until the backend's stream brings it:
   * `before`, the last seq the backend can have given a state older than it
   * (its sender showed `prevSeq`, so its own comes after one more at most).
   */
  let fromMesh: {
    id: string
    before: number
    timer: ReturnType<typeof setTimeout>
  } | null = null

  function awaitEcho({ id, prevSeq }: { id: string; prevSeq: number }) {
    clearTimeout(fromMesh?.timer)
    const timer = setTimeout(() => {
      fromMesh = null
      logger.debug('A live state from the mesh never reached the backend')
      showConfirmed()
    }, MESH_ECHO_MS)
    fromMesh = { id, before: prevSeq + 1, timer }
  }

  function forgetMeshState() {
    clearTimeout(fromMesh?.timer)
    fromMesh = null
  }

  /**
   * What the screens here show, as last published or shown from another
   * device (JSON): a broadcast of the same is not sent again.
   */
  let shownState: string | null = null

  function show(known: Pick<KnownState, 'id' | 'state'>) {
    shownState = JSON.stringify(known.state)
    // Shown first: what hears the broadcast sees it follows another device.
    setShownLive({ id: known.id })
    applyLiveState(known.state)
  }

  /** Back to what the church shows: a state from the mesh it never took. */
  function showConfirmed() {
    if (confirmed && shownLive().id !== confirmed.id) show(confirmed)
  }

  function onOutcome(
    sent: { id: string; state: LiveState },
    outcome: PublishOutcome,
  ) {
    if (outcome.kind === 'accepted') {
      if (outcome.seq <= shownLive().seq) return
      setShownLive({ seq: outcome.seq })
      confirmed = { seq: outcome.seq, id: sent.id, state: sent.state }
      // A state another device sent while ours was on its way lost to ours.
      if (shownLive().id !== sent.id && !publisher.hasPending()) show(confirmed)
      return
    }
    // Refused (the PC holds the live state, or for good): the screens keep
    // what was just presented here; the church's next change still shows.
    if (outcome.kind === 'pcLive') onRefusedForPc(outcome.lease)
    publisher.dropPending()
  }

  /**
   * The backend refused a state: the PC holds the live state. The page
   * moves to the PC only for a lease this browser didn't know of: one the
   * stream already told it of is the PC's it just couldn't reach (remote
   * access off), which refuses each state presented here.
   */
  function onRefusedForPc(refusedBy: LiveLease | null) {
    const known = lease !== null && lease.deviceId === refusedBy?.deviceId
    if (refusedBy) lease = refusedBy
    if (!known) options.onPcLive(refusedBy)
  }

  const publisher = createLivePublisher(
    (pending) => sendLiveState(target, pending.id, pending.state),
    onOutcome,
  )

  /**
   * A change the backend accepted, from any device (the stream). While a
   * state from the mesh waits for its own, a change that can be older than
   * it is never shown over it; a newer one is shown at once.
   */
  function onChange(change: KnownState) {
    if (change.seq <= shownLive().seq) return
    setShownLive({ seq: change.seq })
    confirmed = change
    if (fromMesh) {
      const older = change.seq <= fromMesh.before && change.id !== fromMesh.id
      if (older) return
      forgetMeshState()
    }
    if (isOwnLive(change.id) || shownLive().id === change.id) return
    publisher.dropPending()
    show(change)
  }

  /**
   * The stream's hello. A seq below the one shown means the backend
   * restarted and lost its newest states: its own is the church's again.
   * Else a browser catches up on the newest, unless stale. A lease the PC
   * already held is no reason to move: this browser runs its own server
   * because it just couldn't reach the PC. Whatever stream it starts, the
   * church's writes told before it listened are read now.
   */
  function onHello(snapshot: LiveSnapshot) {
    catchUpMissed()
    lease = snapshot.lease
    if (snapshot.seq < shownLive().seq) return followRestartedBackend(snapshot)
    if (options.isPc) return
    if (!snapshot.state || !snapshot.id || snapshot.updatedAt === null) return
    if (Date.now() - snapshot.updatedAt > LIVE_STATE_MAX_AGE_MS) return
    const known = { seq: snapshot.seq, id: snapshot.id, state: snapshot.state }
    if (presentedSince(snapshot.updatedAt)) return catchUpTo(known)
    onChange(known)
  }

  /**
   * Whether the screens show something presented here after the backend's
   * newest (its time, `updatedAt`): one on its way to the backend, or one
   * presented before the page started again, which this device kept.
   * Screens with nothing on them never do, however new their stamp: a new
   * device's, or a stale slide cleared as the page started.
   */
  function presentedSince(updatedAt: number): boolean {
    if (publisher.hasPending()) return true
    const own = getPresentationState()
    return showsAnything(own) && own.updatedAt > updatedAt
  }

  /** The backend's newest, known without being shown: it is older. */
  function catchUpTo(known: KnownState) {
    if (known.seq <= shownLive().seq) return
    setShownLive({ seq: known.seq })
    confirmed = known
  }

  /**
   * The backend counts from an older seq again: the PC sends it what it
   * shows (it holds the live state), a browser shows the backend's state,
   * unless one of its own is on its way (it then becomes the newest).
   */
  function followRestartedBackend(snapshot: LiveSnapshot) {
    logger.info(
      'The backend lost the newest live states: starting from its own',
    )
    setShownLive({ seq: snapshot.seq })
    confirmed = null
    forgetMeshState()
    if (publisher.hasPending()) return
    if (options.isPc) return publishLocal(toLiveState(getPresentationState()))
    if (!snapshot.state || !snapshot.id) return
    confirmed = { seq: snapshot.seq, id: snapshot.id, state: snapshot.state }
    if (shownLive().id !== snapshot.id) show(confirmed)
  }

  /** The PC took the lease: the backend's state, or the PC's own, is the church's. */
  function onLeaseTaken(snapshot: LiveSnapshot) {
    if (publisher.hasPending()) return
    if (snapshot.id && shownLive().id === snapshot.id) return
    const { id, state } = snapshot
    const interruptedAt = readInterruptedState()?.updatedAt
    if (id && isLiveState(state) && shouldAdoptLive(snapshot, interruptedAt)) {
      logger.info('Showing what the church presented while this PC was away')
      setShownLive({ seq: Math.max(shownLive().seq, snapshot.seq) })
      confirmed = { seq: snapshot.seq, id, state }
      show(confirmed)
      return
    }
    publishLocal(toLiveState(getPresentationState()))
  }

  /**
   * This device's screens changed: published unless they show what they
   * already did (a broadcast that changed nothing the others draw).
   */
  function publishChange(state: LiveState) {
    if (JSON.stringify(state) === shownState) return
    publishLocal(state)
  }

  function publishLocal(state: LiveState) {
    shownState = JSON.stringify(state)
    const id = crypto.randomUUID().replaceAll('-', '')
    const prevSeq = shownLive().seq
    forgetMeshState()
    markOwnLive(id)
    publisher.publish(id, state)
    if (options.isPc || !lease) {
      options.mesh?.broadcast({
        type: 'live',
        id,
        state: withOwnClock(state),
        prevSeq,
      })
    }
  }

  /** A peer's state over the mesh: shown now; the backend's echo only confirms it. */
  function onMeshMessage(message: MeshMessage, from: MeshPeer) {
    if (message.type !== 'live') return
    if (!shouldShowMeshLive(message, from, { isPc: options.isPc, lease }))
      return
    publisher.dropPending()
    show({ id: message.id, state: inOwnClock(message.state) })
    awaitEcho(message)
  }

  // A mesh sharing the stream: opened as a mesh peer, the mesh hears it too.
  const meshStream = options.mesh?.stream
  const stream = followLiveStream(
    target,
    { headers: liveHeaders(target), ...(meshStream && { query: '?mesh=1' }) },
    {
      onHello: (snapshot) => {
        meshStream?.onHello(snapshot)
        onHello(keptInOwnClock(snapshot))
      },
      onChange: (change) =>
        onChange({ ...change, state: inOwnClock(change.state) }),
      onLease: (next) => {
        lease = next
        if (!options.isPc && next) options.onPcLive(next)
      },
      onOther: (event) => {
        meshStream?.onOther(event)
        if (event.event === 'changes')
          catchUp(event.data as ChangeNotice, 'backend')
      },
    },
    abort.signal,
  )
  const held = options.isPc
    ? holdLiveLease(
        target,
        (snapshot) => onLeaseTaken(keptInOwnClock(snapshot)),
        abort.signal,
      )
    : null
  const stopMesh = [
    options.mesh?.onMessage(onMeshMessage),
    followChangeNotices(options.mesh),
  ]

  return {
    publishChange,
    async stop(): Promise<void> {
      forgetMeshState()
      abort.abort()
      publisher.stop()
      for (const stop of stopMesh) stop?.()
      await Promise.all([stream, held?.release()])
    },
  }
}

export type LiveSession = ReturnType<typeof createLiveSession>
