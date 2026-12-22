import path from 'node:path'

import tauriConfig from '../../../tauri/tauri.conf.json'

const ICON = path.join(import.meta.dir, '../../../tauri/icons/icon.ico')

/**
 * `bun build --compile` flags giving the Windows sidecar Church Hub's name
 * and icon: without them Windows' firewall asks about "Bun" by "Oven". Bun
 * sets them only when it runs on Windows, where every Windows build is made.
 */
export function windowsMetadata(): string[] {
  if (process.platform !== 'win32') return []
  const { productName, version } = tauriConfig
  return [
    `--windows-title=${productName}`,
    `--windows-description=${productName}`,
    `--windows-publisher=${productName}`,
    `--windows-version=${version}.0`,
    `--windows-icon=${ICON}`,
  ]
}
