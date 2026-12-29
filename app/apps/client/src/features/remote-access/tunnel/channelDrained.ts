/** What may wait in the channel: more only fills memory, and delays the rest. */
const HIGH_WATER_BYTES = 1024 * 1024
const LOW_WATER_BYTES = 256 * 1024

/** Resolves when `channel` can take more of a large upload. */
export function channelDrained(channel: RTCDataChannel): () => Promise<void> {
  channel.bufferedAmountLowThreshold = LOW_WATER_BYTES
  return () => {
    if (channel.bufferedAmount < HIGH_WATER_BYTES) return Promise.resolve()
    return new Promise((resolve) => {
      const go = () => {
        channel.removeEventListener('bufferedamountlow', go)
        channel.removeEventListener('close', go)
        resolve()
      }
      channel.addEventListener('bufferedamountlow', go)
      channel.addEventListener('close', go)
    })
  }
}
