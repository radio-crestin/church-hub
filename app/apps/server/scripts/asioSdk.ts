/** biome-ignore-all lint/suspicious/noConsole: <> */

/**
 * Steinberg's ASIO SDK for the Windows audio process (cpal's `asio` host),
 * used under its GPLv3 licence (the SDK is dual-licensed: Steinberg's
 * proprietary licence or GPLv3; Church Hub chose GPLv3, so the audio process
 * built with it is GPLv3: app/tauri/crates/church-hub-audio/LICENSE).
 *
 * Fetched at build time from Steinberg, pinned by version and SHA-256, and
 * cached outside the checkout (never committed: the SDK's own terms). A
 * folder in CPAL_ASIO_DIR wins (an SDK already on the machine).
 */
import { execFileSync } from 'node:child_process'
import { createHash } from 'node:crypto'
import { existsSync, mkdirSync, renameSync, rmSync } from 'node:fs'
import { homedir } from 'node:os'
import path from 'node:path'

import { SYSTEM_TAR } from './systemTar'

/**
 * 2.3.4, the first under GPLv3: asio-sys 0.4.0 can't compile 2.3.5, whose host headers include from the SDK's root
 * (cpal fixed it in 8472a714b, not released yet). Move to 2.3.5 with the asio-sys release that carries that fix.
 */
const VERSION = '2.3.4_2025-10-15'
const URL = `https://download.steinberg.net/sdk_downloads/ASIO-SDK_${VERSION}.zip`
const SHA256 =
  'd5ebf0c20dd2c5f43771fd0c1418f4b361bf52434ee670097cfa6b3a335e2eca'
const EXTRACT_TIMEOUT_MS = 2 * 60_000

/** Where the SDK is cached per user: %LOCALAPPDATA% on Windows, ~/.cache elsewhere. */
function cacheRoot(): string {
  const base =
    process.platform === 'win32'
      ? (process.env.LOCALAPPDATA ?? path.join(homedir(), 'AppData', 'Local'))
      : (process.env.XDG_CACHE_HOME ?? path.join(homedir(), '.cache'))
  return path.join(base, 'church-hub', 'asio-sdk')
}

/** Unpacks a zip: Windows' own tar reads zips; elsewhere unzip. */
function extract(zip: string, into: string) {
  if (process.platform === 'win32') {
    execFileSync(SYSTEM_TAR, ['-xf', zip, '-C', into], {
      stdio: 'pipe',
      timeout: EXTRACT_TIMEOUT_MS,
    })
  } else {
    execFileSync('unzip', ['-q', zip, '-d', into], {
      stdio: 'pipe',
      timeout: EXTRACT_TIMEOUT_MS,
    })
  }
}

/**
 * The SDK's folder (the one holding common/, host/ and host/pc/), for
 * CPAL_ASIO_DIR: the one CPAL_ASIO_DIR names, else the pinned download,
 * fetched once and checked against its SHA-256.
 */
export async function asioSdkDir(): Promise<string> {
  const given = process.env.CPAL_ASIO_DIR
  if (given) return given
  const dir = path.join(cacheRoot(), VERSION)
  const sdk = path.join(dir, 'ASIOSDK')
  if (existsSync(path.join(sdk, 'host', 'pc', 'asiolist.cpp'))) return sdk

  console.log(`Fetching Steinberg's ASIO SDK ${VERSION} (GPLv3)...`)
  const response = await fetch(URL)
  if (!response.ok) {
    throw new Error(`ASIO SDK download failed: HTTP ${response.status} ${URL}`)
  }
  const bytes = new Uint8Array(await response.arrayBuffer())
  const sum = createHash('sha256').update(bytes).digest('hex')
  if (sum !== SHA256) {
    throw new Error(
      `ASIO SDK checksum mismatch: ${sum}, expected ${SHA256} (${URL}); Steinberg may have replaced the file: check it and pin the new one in scripts/asioSdk.ts`,
    )
  }
  const staging = `${dir}.${process.pid}.tmp`
  rmSync(staging, { recursive: true, force: true })
  mkdirSync(staging, { recursive: true })
  const zip = path.join(staging, 'asio-sdk.zip')
  await Bun.write(zip, bytes)
  extract(zip, staging)
  rmSync(zip)
  rmSync(dir, { recursive: true, force: true })
  renameSync(staging, dir)
  return sdk
}
