/** Whether this browser can play the H.264 stream. */
export function supportsShareVideo(): boolean {
  return typeof window !== 'undefined' && 'VideoDecoder' in window
}
