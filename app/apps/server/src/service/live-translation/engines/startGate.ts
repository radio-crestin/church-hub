const START_TIMEOUT_MS = 15_000

/**
 * Holds an engine's start() until the provider confirms the session, so a
 * refused key or an exhausted quota fails the start instead of arriving
 * after the page already shows the translation running. Settles once.
 */
export function startGate(provider: string) {
  let pending = true
  let settle: (error?: Error) => void = () => {}
  const ready = new Promise<void>((resolve, reject) => {
    const timer = setTimeout(
      () => settle(new Error(`Timed out connecting to ${provider}`)),
      START_TIMEOUT_MS,
    )
    settle = (error) => {
      if (!pending) return
      pending = false
      clearTimeout(timer)
      if (error) reject(error)
      else resolve()
    }
  })
  // start() awaits `ready`; this keeps a failure that comes before it does
  // from being reported as unhandled.
  ready.catch(() => {})
  return {
    ready,
    isPending: () => pending,
    open: () => settle(),
    fail: (message: string) => settle(new Error(message)),
  }
}

export type StartGate = ReturnType<typeof startGate>
