/**
 * Which live state this device shows: the backend's `seq` it has caught up
 * to, and the id of the state on its screens (its own or another
 * device's). Ids this device wrote are remembered a while, so the backend
 * echoing them back is never applied over a newer local change.
 */
const MY_IDS_KEPT = 64

const shown = { seq: 0, id: null as string | null }
const myIds: string[] = []

export function shownLive(): Readonly<typeof shown> {
  return shown
}

export function setShownLive(patch: Partial<typeof shown>): void {
  Object.assign(shown, patch)
}

/** A state this device wrote: it shows it now. */
export function markOwnLive(id: string): void {
  myIds.push(id)
  if (myIds.length > MY_IDS_KEPT) myIds.shift()
  shown.id = id
}

export function isOwnLive(id: string): boolean {
  return myIds.includes(id)
}

/**
 * Whether the screens show what another device presented: this device then
 * only follows it, and leaves its timers (a looping slideshow, timed steps)
 * to the device that presented it.
 */
export function isFollowingRemoteLive(): boolean {
  return shown.id !== null && !isOwnLive(shown.id)
}

/** Whether the church shows what this device presented. */
export function isShowingOwnLive(): boolean {
  return shown.id !== null && isOwnLive(shown.id)
}

/** Whether the backend tells this device each change now (its stream is open). */
let connected = false

export function setLiveConnected(isOpen: boolean): void {
  connected = isOpen
}

export function isLiveConnected(): boolean {
  return connected
}

/** Forgets everything (another church, or tests). */
export function resetShownLive(): void {
  shown.seq = 0
  shown.id = null
  myIds.length = 0
}
