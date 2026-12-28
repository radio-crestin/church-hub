import { analysisPaths } from './analysisPaths'
import { findOrFetchUv } from './findOrFetchUv'
import { installedVersions } from './installedVersions'
import { installLock } from './installLock'
import { installRuns } from './installRuns'
import { packageName } from './packageName'
import { pipInstall } from './pipInstall'
import { readAddedPackages } from './readAddedPackages'
import { readPythonState } from './readPythonState'
import { runStep } from './runStep'
import { uvEnv } from './uvEnv'
import { writeJsonFile } from './writeJsonFile'
import { writePythonState } from './writePythonState'
import { MixingInputError } from '../console/mixingErrors'

/** Forgets a library an agent added and uninstalls it; false when it wasn't one. */
export async function removePythonPackage(name: string): Promise<boolean> {
  const key = packageName(name)
  const list = readAddedPackages()
  const found = list.find((a) => packageName(a.spec) === key)
  if (!found) return false
  const state = readPythonState()
  const p = analysisPaths().python
  if (state.status === 'ready' && state.python) {
    if (installRuns.python || !installLock.take(p.lock)) {
      throw new MixingInputError(
        'Another install is running: try again in a minute',
      )
    }
    try {
      const uv = await findOrFetchUv(p.log)
      const env = uvEnv()
      await runStep(uv, ['pip', 'uninstall', '--python', state.python, key], {
        env,
        log: p.log,
      })
      // One the core libraries need, too (numpy), comes back in their version.
      await pipInstall(uv, state.python, [], { env, log: p.log })
      const versions = await installedVersions(uv, state.python, env, p.log)
      writePythonState({
        ...readPythonState(),
        versions,
        updatedAt: new Date().toISOString(),
      })
    } finally {
      installLock.release(p.lock)
    }
  }
  writeJsonFile(
    p.packages,
    list.filter((a) => a !== found),
  )
  return true
}
