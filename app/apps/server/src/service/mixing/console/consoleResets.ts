const FX_TYPE = /^\/fx\/(\d)\/type$/
/** Every effect slot's parameters, on the X32 and the X Air (/fx/N/par/01..64). */
const FX_PARAMS = 64

/**
 * The addresses the console sets by itself when Church Hub writes this one:
 * loading another effect into a slot resets its parameters to that effect's
 * defaults. Their reports are part of Church Hub's write, never the
 * operator's moves (locked, logged as the console's).
 */
export function consoleResets(address: string): string[] {
  const fx = FX_TYPE.exec(address)
  if (!fx) return []
  return Array.from(
    { length: FX_PARAMS },
    (_, i) => `/fx/${fx[1]}/par/${String(i + 1).padStart(2, '0')}`,
  )
}
