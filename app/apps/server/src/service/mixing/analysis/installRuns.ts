import type { PythonState, RustState } from './types'

/** The install this process runs now, per environment (one at a time each). */
export const installRuns: {
  python: Promise<PythonState> | null
  rust: Promise<RustState> | null
} = { python: null, rust: null }
