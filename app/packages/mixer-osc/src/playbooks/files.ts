// Church Hub's stand-in for osc-mcp's src/playbooks/files.ts: only the atomic write the mock driver uses.
import fs from 'node:fs'

/** Writes a temp file, then renames it onto `file`, so no reader sees half a file. */
export function writeAtomic(file: string, content: string | Buffer): void {
  const tmp = `${file}.${process.pid}.tmp`
  fs.writeFileSync(tmp, content)
  fs.renameSync(tmp, file)
}
