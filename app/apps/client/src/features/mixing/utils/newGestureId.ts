/** A drag's id; crypto.randomUUID needs a secure page, which a phone on the church's network isn't. */
export function newGestureId(): string {
  return `${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 10)}`
}
