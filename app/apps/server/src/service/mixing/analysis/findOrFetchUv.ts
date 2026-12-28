import {
  appendFileSync,
  chmodSync,
  existsSync,
  mkdirSync,
  rmSync,
  writeFileSync,
} from 'node:fs'
import { dirname, join } from 'node:path'

import { analysisPaths } from './analysisPaths'
import { commandWorks } from './commandWorks'
import { downloadVerified } from './downloadVerified'
import { exeName } from './exeName'
import { findFile } from './findFile'
import { isCompiledSidecar } from './isCompiledSidecar'
import { requireInstallAllowed } from './requireInstallAllowed'
import { runStep } from './runStep'
import { uvAsset } from './uvAsset'
import { builtForOtherCpu } from '../../../utils/builtForOtherCpu'

/** Windows 10+ ships bsdtar, which unpacks zips; a tar from Git or MSYS on PATH would not. */
const tar = () =>
  process.platform === 'win32'
    ? join(process.env.SystemRoot ?? 'C:\\Windows', 'System32', 'tar.exe')
    : 'tar'

/** A uv for another CPU would bring that CPU's Python, so it is never even started. */
const usable = async (uv: string) =>
  !builtForOtherCpu(uv) && (await commandWorks(uv))

/**
 * uv: $CHURCH_HUB_UV, one beside the sidecar, uv on PATH, the one downloaded
 * before, else astral-sh/uv's latest release for this OS, checked against its
 * checksum (only when a person allowed installs).
 */
export async function findOrFetchUv(log: string): Promise<string> {
  const exe = exeName('uv')
  if (process.env.CHURCH_HUB_UV) return process.env.CHURCH_HUB_UV
  const beside = join(dirname(process.execPath), exe)
  if (isCompiledSidecar() && existsSync(beside) && (await usable(beside))) {
    return beside
  }
  const onPath = Bun.which('uv')
  if (onPath && (await usable(onPath))) return onPath
  const { uvDir } = analysisPaths().python
  const local = findFile(uvDir, exe)
  if (local && (await usable(local))) return local

  requireInstallAllowed()
  const asset = uvAsset(process.platform, process.arch)
  if (!asset) {
    throw new Error(`uv has no build for ${process.platform}-${process.arch}`)
  }
  const url = `https://github.com/astral-sh/uv/releases/latest/download/${asset}`
  appendFileSync(log, `\nDownloading ${url}\n`)
  const file = await downloadVerified(url)
  rmSync(uvDir, { recursive: true, force: true })
  mkdirSync(uvDir, { recursive: true })
  const archive = join(uvDir, asset)
  writeFileSync(archive, file)
  await runStep(tar(), ['-xf', archive, '-C', uvDir], { log })
  rmSync(archive, { force: true })
  const found = findFile(uvDir, exe)
  if (!found) throw new Error(`The uv download had no ${exe} in it`)
  if (process.platform !== 'win32') chmodSync(found, 0o755)
  return found
}
