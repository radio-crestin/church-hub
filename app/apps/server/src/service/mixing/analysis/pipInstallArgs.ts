/**
 * `uv pip install` for one or more requirements, built wheels only: a source
 * package's build script never runs on this computer.
 */
export function pipInstallArgs(python: string, specs: string[]): string[] {
  return [
    'pip',
    'install',
    '--only-binary',
    ':all:',
    '--python',
    python,
    ...specs,
  ]
}
