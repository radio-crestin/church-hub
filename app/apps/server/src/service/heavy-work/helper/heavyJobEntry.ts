import { HEAVY_JOB_FLAG } from '../heavyJobFlag'

// Runs only in a heavy job's helper process (startHelper). Imported early by
// the server entry, so its top-level await holds the rest of the server back:
// no port, no second server. A dedicated flag, because Bun's compiled binary
// ignores Node flags like `-e` (CLAUDE.md, Cross-platform).
if (process.argv.includes(HEAVY_JOB_FLAG)) {
  const { runAsHelper } = await import('./runAsHelper')
  await runAsHelper()
}
