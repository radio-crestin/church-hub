/**
 * How long a joined phone's device, last confirmed by the sync service, is
 * still trusted while the service doesn't answer: a backend outage never
 * signs a phone out in the middle of a service. A device revoked from this
 * PC ends at once (closeDeviceSessions).
 */
export const OFFLINE_GRACE_MS = 12 * 60 * 60_000
