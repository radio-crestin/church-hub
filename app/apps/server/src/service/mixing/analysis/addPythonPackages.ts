import { appendFileSync } from 'node:fs'

import { analysisPaths } from './analysisPaths'
import { findOrFetchUv } from './findOrFetchUv'
import { installedVersions } from './installedVersions'
import { installLock } from './installLock'
import { installRuns } from './installRuns'
import { packageName } from './packageName'
import { pipInstallArgs } from './pipInstallArgs'
import { readAddedPackages } from './readAddedPackages'
import { readPythonState } from './readPythonState'
import { requireInstallAllowed } from './requireInstallAllowed'
import { runStep } from './runStep'
import { uvEnv } from './uvEnv'
import { validPackageSpec } from './validPackageSpec'
import { writeJsonFile } from './writeJsonFile'
import { writePythonState } from './writePythonState'
import { MixingInputError } from '../console/mixingErrors'

export interface AddResult {
  installed: { spec: string; version: string | null }[]
  failed: { spec: string; error: string }[]
}

/**
 * Installs libraries an agent asked for (uv pip install, from PyPI) and
 * remembers them, so a reinstall gets them back. Python must be ready.
 */
export async function addPythonPackages(
  specs: string[],
  use: string,
): Promise<AddResult> {
  requireInstallAllowed()
  const wanted = [...new Set(specs.map((s) => s.trim()).filter(Boolean))]
  const bad = wanted.filter((s) => !validPackageSpec(s))
  if (!wanted.length) throw new MixingInputError('Name at least one package')
  if (bad.length) {
    throw new MixingInputError(
      `Not a package name pip takes from PyPI: ${bad.join(', ')} (a name, extras and a version only, e.g. "madmom" or "essentia==2.1b6"; no URLs, paths or flags)`,
    )
  }
  const state = readPythonState()
  if (state.status !== 'ready' || !state.python) {
    throw new MixingInputError(
      `Python is ${state.status}: call python_env (install: true), then add packages once it is ready`,
    )
  }
  const p = analysisPaths().python
  if (installRuns.python || !installLock.take(p.lock)) {
    throw new MixingInputError(
      'Another install is running: try again in a minute',
    )
  }
  const result: AddResult = { installed: [], failed: [] }
  try {
    appendFileSync(
      p.log,
      `\nAdding ${wanted.join(' ')}, ${new Date().toISOString()}\n`,
    )
    const uv = await findOrFetchUv(p.log)
    const env = uvEnv(p.root)
    // One at a time: one that won't build doesn't stop the others.
    for (const spec of wanted) {
      await runStep(uv, pipInstallArgs(state.python, [spec]), {
        env,
        log: p.log,
      })
        .then(() => result.installed.push({ spec, version: null }))
        .catch((error) =>
          result.failed.push({
            spec,
            error: error instanceof Error ? error.message : String(error),
          }),
        )
    }
    const versions = await installedVersions(uv, state.python, env, p.log)
    for (const item of result.installed)
      item.version = versions[packageName(item.spec)] ?? null
    const now = new Date().toISOString()
    const names = new Set(result.installed.map((i) => packageName(i.spec)))
    writeJsonFile(p.packages, [
      ...readAddedPackages().filter((a) => !names.has(packageName(a.spec))),
      ...result.installed.map((i) => ({ spec: i.spec, use, addedAt: now })),
    ])
    writePythonState({ ...readPythonState(), versions, updatedAt: now })
    return result
  } finally {
    installLock.release(p.lock)
  }
}
