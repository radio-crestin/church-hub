const OPEN_MS = 15_000

/** Resolves once the computer's side of `channel` is there; throws past `withinMs`. */
export function channelOpen(channel: RTCDataChannel, withinMs = OPEN_MS) {
  return new Promise<void>((resolve, reject) => {
    if (channel.readyState === 'open') return resolve()
    channel.addEventListener('open', () => resolve())
    setTimeout(
      () => reject(new Error('The computer did not connect')),
      withinMs,
    )
  })
}
