import { execFile } from 'node:child_process'

/**
 * TEMPORARY (CH-346): on Windows CI, every minute, the processes that used
 * the most CPU since the last sample, printed to the job log.
 */
type Row = {
  ProcessId: number
  Name: string
  KernelModeTime: number
  UserModeTime: number
  WorkingSetSize: number
  CommandLine: string | null
}

const QUERY =
  'Get-CimInstance Win32_Process | Select-Object ProcessId,Name,KernelModeTime,UserModeTime,WorkingSetSize,CommandLine | ConvertTo-Json -Compress'

export function startCpuSampler(): void {
  if (process.platform !== 'win32' || !process.env.CI) return
  let previous = new Map<number, number>()
  const sample = () =>
    execFile(
      'pwsh',
      ['-NoProfile', '-Command', QUERY],
      { maxBuffer: 64 * 1024 * 1024, windowsHide: true },
      (error, stdout) => {
        if (error) {
          process.stdout.write(`[cpu] sample failed: ${error}\n`)
          return
        }
        const rows = JSON.parse(stdout) as Row[]
        const now = new Map<number, number>()
        const used = rows.map((row) => {
          const cpu = (row.KernelModeTime + row.UserModeTime) / 1e7
          now.set(row.ProcessId, cpu)
          return { row, delta: cpu - (previous.get(row.ProcessId) ?? 0) }
        })
        previous = now
        const counts = new Map<string, number>()
        for (const { Name } of rows)
          counts.set(Name, (counts.get(Name) ?? 0) + 1)
        const lines = used
          .sort((a, b) => b.delta - a.delta)
          .slice(0, 10)
          .map(
            ({ row, delta }) =>
              `  ${row.Name}#${row.ProcessId} +${delta.toFixed(1)}s ${Math.round(row.WorkingSetSize / 1e6)}MB ${(row.CommandLine ?? '').slice(0, 180)}`,
          )
        const top = [...counts]
          .sort((a, b) => b[1] - a[1])
          .slice(0, 12)
          .map(([name, n]) => `${name}=${n}`)
          .join(' ')
        process.stdout.write(
          `[cpu] ${new Date().toISOString()} processes=${rows.length}\n${lines.join('\n')}\n  counts: ${top}\n`,
        )
      },
    )
  sample()
  setInterval(sample, 60_000).unref()
}
