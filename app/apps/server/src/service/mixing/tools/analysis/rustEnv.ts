import { join } from 'node:path'
import { z } from 'zod'

import { analysisPaths } from '../../analysis/analysisPaths'
import { ensureRustEnv } from '../../analysis/ensureRustEnv'
import { exeName } from '../../analysis/exeName'
import { installRuns } from '../../analysis/installRuns'
import { readAnalysisSettings } from '../../analysis/readAnalysisSettings'
import { readRustState } from '../../analysis/readRustState'
import { removeRustEnv } from '../../analysis/removeRustEnv'
import { mixingLogger } from '../../logger'
import { defineTool } from '../../mcp/defineTool'
import { requireAdminOrLocalAgent } from '../../mcp/requireAdminOrLocalAgent'
import { requirePermission } from '../../mcp/requirePermission'

/** How to run cargo with this toolchain, in the shell of this OS. */
function runHint(home: {
  rustupHome: string
  cargoHome: string
  bin: string
}): string {
  if (process.platform === 'win32') {
    return `$env:RUSTUP_HOME="${home.rustupHome}"; $env:CARGO_HOME="${home.cargoHome}"; $env:PATH="${home.bin};$env:PATH"; cargo run --release (PowerShell)`
  }
  return `RUSTUP_HOME="${home.rustupHome}" CARGO_HOME="${home.cargoHome}" PATH="${home.bin}:$PATH" cargo run --release`
}

export const rustEnvTool = defineTool({
  name: 'rust_env',
  description:
    "A Rust toolchain (stable cargo and rustc, minimal profile) for programs of your own: a fast pass over a whole service's audio, a DSP prototype, " +
    "a tool Python is too slow for. It lives in the app's data folder and never touches a Rust the person has; install: true sets it up " +
    "(a few hundred MB, a few minutes; call again to see it ready) unless a person turned installs off in Settings › Mixing › Listening and analysis. Returns cargo's path " +
    "and the environment to run it with (RUSTUP_HOME, CARGO_HOME, PATH). Put projects in the console's or room's workspace (workspace_get) " +
    'under scripts/<name>/ (cargo new there). Python (python_env) is usually enough: use Rust when it is not. Never touches the console.',
  input: z.object({
    install: z
      .boolean()
      .optional()
      .describe('Install it when missing or failed'),
    update: z.boolean().optional().describe('Update the stable toolchain'),
    remove: z.boolean().optional().describe('Remove it to free the space'),
  }),
  permission: 'mixing.view',
  review: true,
  run: ({ install, update, remove }, caller) => {
    if (install || update || remove) {
      requirePermission(caller, 'mixing.setup', 'Installing or removing Rust')
    }
    if (install || update) requireAdminOrLocalAgent(caller, 'install Rust')
    const p = analysisPaths().rust
    if (remove) return { status: 'missing', removed: removeRustEnv() }
    if (update || (install && readRustState().status !== 'ready')) {
      // Runs in the background; its outcome goes to state.json and the log.
      ensureRustEnv(update).catch((error) =>
        mixingLogger.error('Rust for agents could not install', {
          error: String(error),
        }),
      )
    }
    const state = readRustState()
    const status = installRuns.rust ? 'installing' : state.status
    const { allowed } = readAnalysisSettings()
    return {
      status,
      ...(state.version && { version: state.version }),
      ...(state.error && { error: state.error }),
      ...(status === 'ready'
        ? {
            cargo: join(p.bin, exeName('cargo')),
            env: {
              RUSTUP_HOME: p.rustupHome,
              CARGO_HOME: p.cargoHome,
              PATH_PREPEND: p.bin,
            },
            run: runHint(p),
          }
        : {
            next:
              status === 'installing'
                ? 'Installing: call rust_env again in a minute.'
                : allowed
                  ? 'Call rust_env with install: true.'
                  : 'Not installed, and installing is turned off on this computer: ask the person at it to turn it on in Settings › Mixing › Listening and analysis.',
          }),
      dir: p.root,
      log: p.log,
      allowed,
    }
  },
})
