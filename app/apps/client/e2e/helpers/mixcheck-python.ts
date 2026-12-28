import { execFileSync } from 'node:child_process'
import {
  existsSync,
  mkdirSync,
  readFileSync,
  rmSync,
  writeFileSync,
} from 'node:fs'
import { dirname, join, resolve } from 'node:path'
import { fileURLToPath } from 'node:url'

import { TEST_DB_PATH } from '../../playwright.config'

/** This worker's server keeps the agents' Python beside its database (CHURCH_HUB_TEST_ANALYSIS_DIR). */
const ROOT = join(dirname(TEST_DB_PATH), 'mixing', 'python')
const VENV = join(ROOT, 'venv')
const STATE = join(ROOT, 'state.json')
const PYTHON =
  process.platform === 'win32'
    ? join(VENV, 'Scripts', 'python.exe')
    : join(VENV, 'bin', 'python')
/** The church_hub package and the versions the app allows, from this checkout. */
const PACKAGE_DIR = resolve(
  dirname(fileURLToPath(import.meta.url)),
  '../../../server/python',
)
/** What mixcheck imports: the agents' full list would take minutes. */
const LIBRARIES = ['numpy', 'scipy', 'soundfile', 'librosa']

export function hasUv(): boolean {
  try {
    execFileSync('uv', ['--version'], { stdio: 'pipe', timeout: 10_000 })
    return true
  } catch {
    return false
  }
}

function writeState(state: object) {
  mkdirSync(ROOT, { recursive: true })
  writeFileSync(
    STATE,
    JSON.stringify({
      versions: {},
      failed: [],
      updatedAt: new Date().toISOString(),
      ...state,
    }),
  )
}

/**
 * The agents' Python as python_env leaves it once installed, made with the
 * uv on this machine from its shared cache (seconds after the first time)
 * instead of the app's own install of every library. False when there is no
 * uv here: the spec skips what needs it.
 */
export function readyMixcheckPython(): boolean {
  if (!existsSync(PYTHON)) {
    if (!hasUv()) return false
    const options = {
      stdio: 'pipe' as const,
      timeout: 300_000,
      cwd: PACKAGE_DIR,
    }
    execFileSync('uv', ['venv', '--python', '3.12', VENV], options)
    execFileSync(
      'uv',
      [
        ...['pip', 'install', '--python', PYTHON],
        ...['--constraint', 'constraints.txt'],
        ...LIBRARIES,
      ],
      options,
    )
  }
  const purelib = execFileSync(
    PYTHON,
    ['-c', "import sysconfig; print(sysconfig.get_paths()['purelib'])"],
    { encoding: 'utf8', timeout: 30_000 },
  ).trim()
  writeFileSync(join(purelib, 'church_hub.pth'), `${PACKAGE_DIR}\n`)
  writeState({ status: 'ready', python: PYTHON, purelib })
  return true
}

/** As if Python for agents was never installed, until `restore` puts it back. */
export function hidePython(): () => void {
  const saved = existsSync(STATE) ? readFileSync(STATE, 'utf8') : null
  writeState({ status: 'missing' })
  return () => {
    if (saved !== null) writeFileSync(STATE, saved)
  }
}

/** Back to never installed, as a new computer starts (the venv stays, for the next spec that readies it). */
export function forgetPython() {
  rmSync(STATE, { force: true })
}
