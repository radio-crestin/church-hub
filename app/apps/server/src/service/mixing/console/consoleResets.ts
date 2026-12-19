const FX_TYPE = /^\/fx\/(\d)\/type$/
/** Every effect slot's parameters, on the X32 and the X Air (/fx/N/par/01..64). */
const FX_PARAMS = 64

/**
 * The addresses the console sets by itself when Church Hub writes this one:
 * loading another effect into a slot resets its parameters to that effect's
 * defaults. Announced with the write (OwnWrites), so what the console
 * reports of them as it takes it is Church Hub's, never the operator's move.
 */
export function consoleResets(address: string): string[] {
  const slot = FX_TYPE.exec(address)?.[1]
  if (slot === undefined) return []
  return Array.from(
    { length: FX_PARAMS },
    (_, i) => `/fx/${slot}/par/${String(i + 1).padStart(2, '0')}`,
  )
}
