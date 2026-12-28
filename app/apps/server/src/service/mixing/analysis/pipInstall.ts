import { CONSTRAINTS } from './constraintsFile'
import { pythonPackageDir } from './pythonPackageDir'
import { readLibraryList } from './readLibraryList'
import { runStep } from './runStep'

/**
 * `uv pip install` of the core libraries and any more requirements, within
 * constraints.txt. The core ones are named every time, so uv finds versions
 * that suit them all, or refuses: a library an agent adds can't leave librosa
 * with a numpy it doesn't work with. Built wheels only: a source package's
 * build script never runs on this computer.
 */
export function pipInstall(
  uv: string,
  python: string,
  specs: string[],
  options: { env: NodeJS.ProcessEnv; log: string },
): Promise<string> {
  return runStep(
    uv,
    [
      ...['pip', 'install', '--only-binary', ':all:'],
      ...['--constraint', CONSTRAINTS, '--python', python],
      ...readLibraryList().core.map((l) => l.name),
      ...specs,
    ],
    // From its folder, by name: uv before 0.13 splits a path at its spaces ("Church Hub.app").
    { ...options, cwd: pythonPackageDir() },
  )
}
