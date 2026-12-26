/** Whether agents may install Python and Rust on this computer (Settings › Mixing › Listening and analysis). */
export interface AnalysisSettings {
  allowed: boolean
  autoInstall: boolean
  /** Whether this person may turn installs on: administrators only. */
  canAllow?: boolean
}

export type EnvStatus = 'missing' | 'installing' | 'ready' | 'failed'

/** What python_env and rust_env answer, as far as Setup shows it. */
export interface AnalysisEnv {
  status: EnvStatus
  /** Rust's `rustc --version`; Python has its interpreter path instead. */
  version?: string
  python?: string
  error?: string
  dir: string
  libraries?: { name: string; version: string | null }[]
}
