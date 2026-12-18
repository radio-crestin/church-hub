/** The church PC's lease lasts this long unless renewed (it renews every 20 s). */
export const LIVE_LEASE_TTL_MS = 60_000
/** A live state's body at most: ids, positions and a few texts. */
export const LIVE_STATE_MAX_BYTES = 128 * 1024
/**
 * At most one bucket write per church this often; the changes between are
 * merged. The saved state is read only when this process starts (or takes
 * the church up again): followers get each change from memory at once, and
 * a stop saves what is left (flush).
 */
export const LIVE_SAVE_INTERVAL_MS = 10_000
/**
 * A church nobody follows, without a lease and with its state saved, is
 * let go from memory after this long untouched; its next caller reads it
 * from the bucket again.
 */
export const LIVE_IDLE_MS = 10 * 60_000
/** Mesh peers (pages and the PC running WebRTC) one church takes at once. */
export const LIVE_MAX_MESH_PEERS = 30
/** A signal (an SDP offer or answer with its candidates) at most. */
export const LIVE_SIGNAL_MAX_BYTES = 16 * 1024
/** How long a peer ticket lasts; the peer refreshes it before. */
export const PEER_TICKET_TTL_MS = 10 * 60 * 1000
/** Streams one church takes at once. */
export const LIVE_MAX_STREAMS = 200
/** Streams one device keeps open: its next one closes its oldest. */
export const LIVE_MAX_STREAMS_PER_DEVICE = 4
/**
 * An open stream's caller is checked again on each write of the church's
 * state, and this often besides: for what no write here tells (another
 * replica's, the admins' allowlist, a token's expiry).
 */
export const LIVE_RECHECK_MS = 60_000
/** A writer's nonce and a stream's peer id: base64url. */
export const LIVE_ID_PATTERN = /^[A-Za-z0-9_-]{8,64}$/
/** Reading the live state and following its stream. */
export const LIVE_VIEW_PERMISSION = 'control_room.view'
/** Publishing a live state. */
export const LIVE_CONTROL_PERMISSION = 'control_room.control'
