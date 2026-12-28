import { constraintsFile } from './constraintsFile'

/**
 * `uv pip install` for one or more requirements, within constraints.txt and
 * built wheels only: a source package's build script never runs on this
 * computer.
 */
export function pipInstallArgs(python: string, specs: string[]): string[] {
  return [
    'pip',
    'install',
    '--only-binary',
    ':all:',
    '--constraint',
    constraintsFile(),
    '--python',
    python,
    ...specs,
  ]
}
