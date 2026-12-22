import { execFileSync } from 'node:child_process'

/**
 * Runs a Windows PowerShell script and gives what it printed; it stops at
 * its first error, which is thrown. Values go in as environment variables
 * (`$env:NAME`), never in the script, so none shows in an error or a log.
 * PSModulePath is left out: the one PowerShell 7 (the CI's shell) sets makes
 * Windows PowerShell load the wrong modules.
 */
export function runWindowsPowerShell(
  script: string,
  values: Record<string, string> = {},
): string {
  const inherited = Object.entries(process.env).filter(
    ([name]) => name.toLowerCase() !== 'psmodulepath',
  )
  try {
    return execFileSync(
      'powershell.exe',
      [
        '-NoProfile',
        '-NonInteractive',
        '-Command',
        `$ErrorActionPreference = 'Stop'\n${script}`,
      ],
      {
        encoding: 'utf8',
        stdio: 'pipe',
        timeout: 60_000,
        env: { ...Object.fromEntries(inherited), ...values },
      },
    ).trim()
  } catch (error) {
    const { stderr, message } = error as Error & { stderr?: string }
    throw new Error(stderr?.trim() || message)
  }
}
