import { execFile } from 'node:child_process'
import { readdir, readFile } from 'node:fs/promises'
import { promisify } from 'node:util'

const run = promisify(execFile)

const NAMES: Partial<Record<NodeJS.Platform, string>> = {
  win32: 'obs64.exe',
  darwin: 'OBS',
}

/** What OBS is called among the running programs; a spec's stand-in has another name, so a real OBS isn't seen. */
const processName = () =>
  process.env.CHURCH_HUB_TEST_OBS_PROCESS ?? NAMES[process.platform] ?? 'obs'

async function runsOnLinux(name: string): Promise<boolean> {
  const pids = (await readdir('/proc')).filter((entry) => /^\d+$/.test(entry))
  const names = await Promise.all(
    // One that ends meanwhile has no name anymore.
    pids.map((pid) => readFile(`/proc/${pid}/comm`, 'utf8').catch(() => '')),
  )
  return names.some((found) => found.trim() === name)
}

/** Whether OBS is open on this computer. */
export async function isObsRunning(): Promise<boolean> {
  const name = processName()
  if (process.platform === 'linux') return runsOnLinux(name)
  if (process.platform === 'win32') {
    const { stdout } = await run(
      'tasklist',
      ['/FI', `IMAGENAME eq ${name}`, '/FO', 'CSV', '/NH'],
      { timeout: 10_000, windowsHide: true },
    )
    return stdout.toLowerCase().includes(`"${name.toLowerCase()}"`)
  }
  // pgrep ends with 1 when it finds none.
  return run('pgrep', ['-x', name], { timeout: 10_000 }).then(
    () => true,
    (error: { code?: unknown }) => {
      if (error.code === 1) return false
      throw error
    },
  )
}
