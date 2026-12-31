export interface Check {
  /** From the repository's root. */
  cwd: string
  command: string[]
  env?: object
}

/** What an installer packs and a test copy hasn't: the desktop shell's tests need none of it. */
const NOTHING_PACKED = JSON.stringify({
  build: { frontendDist: null },
  bundle: { externalBin: null, resources: null },
})

const LIVE_SOUND = ['church-hub-audio', 'church-hub-hostfx']
const LIVE_SOUND_COMMAND = [
  ...['cargo', 'test', '--no-fail-fast'],
  ...LIVE_SOUND.flatMap((crate) => ['-p', crate]),
]

/** Lint, and the types of each app and of the backend. */
export const LINT_AND_TYPES: Check[] = [
  { cwd: 'app', command: ['bun', 'run', 'lint'] },
  { cwd: 'app', command: ['bunx', 'tsc', '--noEmit', '-p', 'apps/client'] },
  { cwd: 'app', command: ['bunx', 'tsc', '--noEmit', '-p', 'apps/server'] },
  { cwd: 'app', command: ['bunx', 'tsc', '--noEmit', '-p', 'apps/landing'] },
  { cwd: 'app', command: ['bunx', 'tsc', '--noEmit', '-p', 'scripts'] },
  { cwd: 'churchhub-backend', command: ['bun', 'run', 'typecheck'] },
]

export const CRATE_TESTS: Check = {
  cwd: 'app/tauri/crates',
  command: [
    ...['cargo', 'test', '--workspace', '--no-fail-fast'],
    ...LIVE_SOUND.flatMap((crate) => ['--exclude', crate]),
  ],
}

export const DESKTOP_SHELL_TESTS: Check = {
  cwd: 'app/tauri',
  command: ['cargo', 'test', '--no-fail-fast'],
  env: { TAURI_CONFIG: NOTHING_PACKED },
}

/**
 * The tests of live sound (the audio sidecar's and Host FX's) go by the clock
 * on the wall: they are built beside the rest and run last, alone.
 */
export const LIVE_SOUND_BUILD: Check = {
  cwd: 'app/tauri/crates',
  command: [...LIVE_SOUND_COMMAND, '--no-run'],
}
export const LIVE_SOUND_TESTS: Check = {
  cwd: 'app/tauri/crates',
  command: LIVE_SOUND_COMMAND,
}

/**
 * The server as churches get it: compiled, laid out like the installed app, and
 * started. It ships the audio programs, so those are built first.
 */
export const COMPILED_SERVER: Check[] = [
  { cwd: 'app/apps/server', command: ['bun', 'run', 'build:audio'] },
  { cwd: 'app/apps/server', command: ['bun', 'run', 'smoke:sidecar'] },
]
