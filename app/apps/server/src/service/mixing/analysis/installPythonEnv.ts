import { existsSync, mkdirSync, rmSync, writeFileSync } from 'node:fs'

import { analysisPaths } from './analysisPaths'
import { findOrFetchUv } from './findOrFetchUv'
import { installedVersions } from './installedVersions'
import { installLock } from './installLock'
import { linkPythonPackage } from './linkPythonPackage'
import { pipInstall } from './pipInstall'
import { readAddedPackages } from './readAddedPackages'
import { readPythonState } from './readPythonState'
import { runStep } from './runStep'
import type { LibraryList, PythonState } from './types'
import { uvEnv } from './uvEnv'
import { venvPython } from './venvPython'
import { writePythonState } from './writePythonState'
import { builtForOtherCpu } from '../../../utils/builtForOtherCpu'
import { mixingLogger } from '../logger'

/** The site-packages of the venv, asked of its own interpreter. */
const PURELIB = "import sysconfig; print(sysconfig.get_paths()['purelib'])"

/**
 * Sets the env up with uv: a CPython venv, the core libraries (all or
 * nothing), then each extra and each library agents added (one failing
 * doesn't stop the rest), and the church_hub package on its path. Its
 * progress and outcome go to state.json, its steps to install.log. An update
 * that can't finish (no internet) leaves a Python that was ready as it was:
 * its list's hash stays the old one, so the next start tries again.
 */
export async function installPythonEnv(
  list: LibraryList,
  hash: string,
): Promise<PythonState> {
  const p = analysisPaths().python
  mkdirSync(p.root, { recursive: true })
  if (!installLock.take(p.lock)) return readPythonState()
  const started = readPythonState()
  const worked =
    started.status === 'ready' && !!started.python && existsSync(started.python)
  const progress = (patch: Partial<PythonState>) =>
    writePythonState({
      ...started,
      ...patch,
      listHash: hash,
      updatedAt: new Date().toISOString(),
    })
  progress({ status: 'installing', error: undefined, failed: [] })
  writeFileSync(
    p.log,
    `Church Hub: Python for agents, ${new Date().toISOString()}\n`,
  )
  mixingLogger.info('Setting up Python for agents', { dir: p.root })
  try {
    const uv = await findOrFetchUv(p.log)
    const env = uvEnv()
    const log = { env, log: p.log }
    const python = venvPython(p.venv)
    if (existsSync(python) && builtForOtherCpu(python)) {
      rmSync(p.venv, { recursive: true, force: true })
      rmSync(p.interpreters, { recursive: true, force: true })
    }
    if (!existsSync(python))
      await runStep(uv, ['venv', p.venv, '--python', list.python], log)
    progress({ status: 'installing', python })
    await pipInstall(uv, python, [], log)
    const failed: string[] = []
    const more = [
      ...list.extras.map((l) => l.name),
      ...readAddedPackages().map((a) => a.spec),
    ]
    for (const spec of more) {
      await pipInstall(uv, python, [spec], log).catch((error) => {
        failed.push(spec)
        mixingLogger.warn('A Python library did not install', {
          library: spec,
          error: String(error),
        })
      })
    }
    const purelib = (await runStep(python, ['-c', PURELIB], log)).trim()
    linkPythonPackage(purelib)
    const done: PythonState = {
      status: 'ready',
      python,
      purelib,
      versions: await installedVersions(uv, python, env, p.log),
      failed,
      listHash: hash,
      updatedAt: new Date().toISOString(),
    }
    writePythonState(done)
    mixingLogger.info('Python for agents is ready', { python, failed })
    return done
  } catch (error) {
    const message = error instanceof Error ? error.message : String(error)
    mixingLogger.warn('Python setup for agents failed', { error: message })
    const failedState: PythonState = {
      ...(worked
        ? started
        : { ...readPythonState(), status: 'failed', listHash: hash }),
      error: message,
      updatedAt: new Date().toISOString(),
    }
    writePythonState(failedState)
    return failedState
  } finally {
    installLock.release(p.lock)
  }
}
