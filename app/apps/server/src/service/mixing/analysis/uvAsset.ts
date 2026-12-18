/** uv's release file for this OS and CPU, or null where uv has none. */
export function uvAsset(
  platform: NodeJS.Platform,
  arch: string,
): string | null {
  const cpu = ({ x64: 'x86_64', arm64: 'aarch64' } as Record<string, string>)[
    arch
  ]
  if (!cpu) return null
  if (platform === 'win32') return `uv-${cpu}-pc-windows-msvc.zip`
  if (platform === 'darwin') return `uv-${cpu}-apple-darwin.tar.gz`
  if (platform === 'linux') return `uv-${cpu}-unknown-linux-gnu.tar.gz`
  return null
}
