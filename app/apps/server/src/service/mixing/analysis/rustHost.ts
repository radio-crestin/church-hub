/**
 * rustup's host triple for this OS and CPU, or null. Windows gets the GNU
 * toolchain (it brings its own linker; MSVC needs Visual Studio's Build
 * Tools), so Windows on ARM, MSVC only, has none.
 */
export function rustHost(
  platform: NodeJS.Platform,
  arch: string,
): string | null {
  const cpu = ({ x64: 'x86_64', arm64: 'aarch64' } as Record<string, string>)[
    arch
  ]
  if (!cpu) return null
  if (platform === 'win32')
    return cpu === 'x86_64' ? 'x86_64-pc-windows-gnu' : null
  if (platform === 'darwin') return `${cpu}-apple-darwin`
  if (platform === 'linux') return `${cpu}-unknown-linux-gnu`
  return null
}
