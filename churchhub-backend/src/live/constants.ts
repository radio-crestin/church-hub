/** The church PC's lease lasts this long unless renewed (it renews every 10 s). */
export const LIVE_LEASE_TTL_MS = 30_000
/** A live state's body at most: ids, positions and a few texts. */
export const LIVE_STATE_MAX_BYTES = 128 * 1024
/** At most one bucket write per church this often; the changes between are merged. */
export const LIVE_SAVE_INTERVAL_MS = 250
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
/** An open stream's caller is checked again this often (a revoked device's stream ends). */
export const LIVE_RECHECK_MS = 5_000
/** A writer's nonce and a stream's peer id: base64url. */
export const LIVE_ID_PATTERN = /^[A-Za-z0-9_-]{8,64}$/
/** Reading the live state and following its stream. */
export const LIVE_VIEW_PERMISSION = 'control_room.view'
/** Publishing a live state. */
export const LIVE_CONTROL_PERMISSION = 'control_room.control'
