import { spawn } from 'node:child_process'
import { existsSync, readFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { fileURLToPath } from 'node:url'

/** TEMPORARY (CH-346): samples Windows CI's processes, printed after the run. */
const OUT = join(tmpdir(), 'church-hub-e2e-cpu-samples.txt')
const SCRIPT = fileURLToPath(new URL('./cpu-sampler.ps1', import.meta.url))

export function startCpuSampler(): void {
  if (process.platform !== 'win32' || !process.env.CI) return
  spawn('pwsh', ['-NoProfile', '-File', SCRIPT, OUT], {
    detached: true,
    stdio: 'ignore',
    windowsHide: true,
  }).unref()
}

export function printCpuSamples(): void {
  if (process.platform !== 'win32' || !existsSync(OUT)) return
  process.stdout.write(`\n[cpu-samples]\n${readFileSync(OUT, 'utf8')}\n`)
}
