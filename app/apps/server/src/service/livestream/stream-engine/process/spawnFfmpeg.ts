import { caBundleEnv } from './caBundleEnv'
import { forgetFfmpegPid, rememberFfmpegPid } from './ffmpegPidFile'
import { type FfmpegProgress, parseProgress } from './parseProgress'
import { readLines } from './readLines'
import { redactSecrets } from './redactSecrets'
import { requireFfmpeg } from '../ffmpeg/requireFfmpeg'

export interface FfmpegProcess {
  pid: number
  /** Its exit code (a kill: non-zero). */
  exited: Promise<number>
  /**
   * Asks it to finish (`q` on its stdin: it closes its outputs, the HLS
   * playlist included), and kills it after `graceMs` if it has not.
   */
  stop: (graceMs: number) => Promise<number>
  kill: () => void
}

interface SpawnOptions {
  args: string[]
  cwd: string
  /** Masked out of every line before `onLine` gets it. */
  secrets: string[]
  /** Each line FFmpeg logs (stderr). */
  onLine: (line: string) => void
  /** Each `-progress pipe:1` report (stdout). */
  onProgress: (progress: FfmpegProgress) => void
}

let running: FfmpegProcess | null = null
let exitHookSet = false

/** The server never leaves its FFmpeg behind, however it exits. */
function killOnServerExit() {
  if (exitHookSet) return
  exitHookSet = true
  process.on('exit', () => running?.kill())
}

/** Starts the stream's FFmpeg: an args array, never a shell. */
export function spawnFfmpeg(options: SpawnOptions): FfmpegProcess {
  const { args, cwd, secrets, onLine, onProgress } = options
  const proc = Bun.spawn([requireFfmpeg(), ...args], {
    cwd,
    env: { ...process.env, ...caBundleEnv() },
    stdin: 'pipe',
    stdout: 'pipe',
    stderr: 'pipe',
  })
  rememberFfmpegPid(proc.pid)
  killOnServerExit()

  void readLines(proc.stderr, (line) => onLine(redactSecrets(line, secrets)))
  const block = new Map<string, string>()
  void readLines(proc.stdout, (line) => {
    const [key = '', ...value] = line.split('=')
    block.set(key, value.join('='))
    if (key !== 'progress') return
    onProgress(parseProgress(block))
    block.clear()
  })

  const alive = () => proc.exitCode === null && proc.signalCode === null
  const kill = () => {
    if (alive()) proc.kill('SIGKILL')
  }
  const handle: FfmpegProcess = {
    pid: proc.pid,
    exited: proc.exited.then((code) => {
      if (running === handle) {
        running = null
        forgetFfmpegPid()
      }
      return code
    }),
    stop: async (graceMs) => {
      if (alive()) {
        proc.stdin.write('q')
        proc.stdin.flush()
      }
      const timer = setTimeout(kill, graceMs)
      const code = await handle.exited
      clearTimeout(timer)
      return code
    },
    kill,
  }
  running = handle
  return handle
}
