/**
 * Whether a request is about what the projector shows. Kept in memory, it
 * waits for nobody: not for the requests before it, nor for a save.
 */
export function isSlideRequest(pathname: string): boolean {
  return pathname.startsWith('/api/presentation/')
}
