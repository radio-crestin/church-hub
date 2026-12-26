/** The listen that has the console's USB sends set now, if one does: one at a time (claimRouting). */
let running: { stop: AbortController; done: Promise<unknown> } | null = null

/** Runs a listen that endListening (or its caller's own `signal`) can stop early; `run` puts the console back itself. */
export async function endableListen<T>(
  signal: AbortSignal | undefined,
  run: (stop: AbortSignal) => Promise<T>,
): Promise<T> {
  const stop = new AbortController()
  const done = run(
    signal ? AbortSignal.any([signal, stop.signal]) : stop.signal,
  )
  const mine = { stop, done }
  // A second listen meanwhile is refused by the first one's hold: it never takes its place here.
  running ??= mine
  try {
    return await done
  } finally {
    if (running === mine) running = null
  }
}

/** Ends an agent's listen now and waits until the console is back as it was: a recording or a playback is starting. */
export async function endListening(): Promise<void> {
  if (!running) return
  const { stop, done } = running
  stop.abort()
  await done.catch(() => undefined)
}
