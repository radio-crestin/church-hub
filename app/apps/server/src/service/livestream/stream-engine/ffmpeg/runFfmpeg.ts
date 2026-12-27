import { requireFfmpeg } from './requireFfmpeg'

export interface FfmpegRun {
  code: number
  stdout: string
  stderr: string
}

/**
 * Runs a short FFmpeg command (a probe, a device list) to its end, killed
 * after `timeoutMs`, or when `signal` aborts. Async, so the server keeps
 * answering meanwhile.
 */
export async function runFfmpeg(
  args: string[],
  timeoutMs = 10_000,
  signal?: AbortSignal,
): Promise<FfmpegRun> {
  const proc = Bun.spawn([requireFfmpeg(), '-hide_banner', ...args], {
    stdin: 'ignore',
    stdout: 'pipe',
    stderr: 'pipe',
    timeout: timeoutMs,
    signal,
    // One that waits on a device that gives nothing ignores a SIGTERM.
    killSignal: 'SIGKILL',
  })
  const [stdout, stderr, code] = await Promise.all([
    new Response(proc.stdout).text(),
    new Response(proc.stderr).text(),
    proc.exited,
  ])
  return { code, stdout, stderr }
}
