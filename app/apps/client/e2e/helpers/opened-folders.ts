import { execFileSync } from 'node:child_process'
import { chmodSync, existsSync, readFileSync, writeFileSync } from 'node:fs'
import { delimiter, join } from 'node:path'

const OPENER = process.platform === 'darwin' ? 'open' : 'xdg-open'

/** Every folder window on the desktop that can be seen; `$close`: closes those showing it. */
const EXPLORER_WINDOWS = `
param([string]$close)
Add-Type -Namespace E2E -Name User32 -MemberDefinition '[DllImport("user32.dll")] public static extern bool IsWindowVisible(IntPtr window);'
$paths = @()
foreach ($window in @((New-Object -ComObject Shell.Application).Windows())) {
  $path = try { $window.Document.Folder.Self.Path } catch { $null }
  if (-not $path) { continue }
  if ($close -and $path.StartsWith($close)) { $window.Quit(); continue }
  if ([E2E.User32]::IsWindowVisible([IntPtr]$window.HWND)) { $paths += $path }
}
[Convert]::ToBase64String([Text.Encoding]::UTF8.GetBytes(($paths -join "\`n")))
`

/**
 * The folders a server has opened in this computer's file manager. On Windows, the
 * real Explorer's windows, only those that show; elsewhere a stand-in for
 * the system's opener, first on the server's PATH, that writes down what it
 * is asked for.
 */
export class OpenedFolders {
  constructor(private readonly dir: string) {}

  /** What the server is started with. */
  prepare(): Record<string, string> {
    if (process.platform === 'win32') {
      writeFileSync(join(this.dir, 'windows.ps1'), EXPLORER_WINDOWS)
      return {}
    }
    const opener = join(this.dir, OPENER)
    writeFileSync(opener, `#!/bin/sh\nprintf '%s\\n' "$1" >> "${this.log}"\n`)
    chmodSync(opener, 0o755)
    return { PATH: `${this.dir}${delimiter}${process.env.PATH}` }
  }

  list(): string[] {
    if (process.platform === 'win32') return this.explorer()
    if (!existsSync(this.log)) return []
    return readFileSync(this.log, 'utf8').trimEnd().split('\n')
  }

  /** Closes the windows showing `folder` or one in it. */
  close(folder: string): void {
    if (process.platform === 'win32') this.explorer(folder)
  }

  private get log() {
    return join(this.dir, 'opened.txt')
  }

  private explorer(close = ''): string[] {
    const script = join(this.dir, 'windows.ps1')
    const said = execFileSync(
      'powershell.exe',
      ['-NoProfile', '-ExecutionPolicy', 'Bypass', '-File', script, close],
      { encoding: 'utf8', timeout: 30_000 },
    )
    const paths = Buffer.from(said.trim(), 'base64').toString('utf8')
    // Not "This PC" and the like, which are no folders.
    return paths.split('\n').filter((path) => existsSync(path))
  }
}
