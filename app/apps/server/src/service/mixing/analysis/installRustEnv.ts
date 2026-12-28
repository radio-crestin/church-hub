import {
  appendFileSync,
  chmodSync,
  existsSync,
  mkdirSync,
  rmSync,
  writeFileSync,
} from 'node:fs'
import { join } from 'node:path'

import { analysisPaths } from './analysisPaths'
import { downloadVerified } from './downloadVerified'
import { exeName } from './exeName'
import { readRustState } from './readRustState'
import { runStep } from './runStep'
import { rustEnv } from './rustEnv'
import { rustHost } from './rustHost'
import type { RustState } from './types'
import { writeRustState } from './writeRustState'
import { builtForOtherCpu } from '../../../utils/builtForOtherCpu'
import { mixingLogger } from '../logger'

/**
 * rustup's minimal stable toolchain in the data folder (RUSTUP_HOME and
 * CARGO_HOME there, never a Rust the person has); updates it when present.
 */
export async function installRustEnv(): Promise<RustState> {
  const p = analysisPaths().rust
  mkdirSync(p.root, { recursive: true })
  writeRustState({
    ...readRustState(),
    status: 'installing',
    error: undefined,
    updatedAt: new Date().toISOString(),
  })
  writeFileSync(
    p.log,
    `Church Hub: Rust for agents, ${new Date().toISOString()}\n`,
  )
  try {
    const host = rustHost(process.platform, process.arch)
    if (!host)
      throw new Error(
        `rustup has no toolchain for ${process.platform}-${process.arch}`,
      )
    const env = rustEnv()
    const log = { env, log: p.log }
    const cargo = join(p.bin, exeName('cargo'))
    if (existsSync(cargo) && !builtForOtherCpu(cargo)) {
      await runStep(join(p.bin, exeName('rustup')), ['update', 'stable'], log)
    } else {
      const url = `https://static.rust-lang.org/rustup/dist/${host}/${exeName('rustup-init')}`
      appendFileSync(p.log, `\nDownloading ${url}\n`)
      const binary = await downloadVerified(url)
      mkdirSync(p.download, { recursive: true })
      const init = join(p.download, exeName('rustup-init'))
      writeFileSync(init, binary)
      if (process.platform !== 'win32') chmodSync(init, 0o755)
      // A toolchain for another CPU, if that is what was here.
      rmSync(p.rustupHome, { recursive: true, force: true })
      rmSync(p.bin, { recursive: true, force: true })
      await runStep(
        init,
        [
          '-y',
          '--no-modify-path',
          '--profile',
          'minimal',
          '--default-toolchain',
          'stable',
          '--default-host',
          host,
        ],
        log,
      )
      rmSync(p.download, { recursive: true, force: true })
    }
    const version = (
      await runStep(join(p.bin, exeName('rustc')), ['--version'], log)
    ).trim()
    const done: RustState = {
      status: 'ready',
      version,
      updatedAt: new Date().toISOString(),
    }
    writeRustState(done)
    mixingLogger.info('Rust for agents is ready', { version })
    return done
  } catch (error) {
    const message = error instanceof Error ? error.message : String(error)
    mixingLogger.warn('Rust setup for agents failed', { error: message })
    const failed: RustState = {
      ...readRustState(),
      status: 'failed',
      error: message,
      updatedAt: new Date().toISOString(),
    }
    writeRustState(failed)
    return failed
  }
}
