/** An import running in this server: aborting it stops it; `done` settles once it has closed every file. */
export interface RunningImport {
  abort: AbortController
  done: Promise<void>
}

/** Imports running in this server, by recording id. */
export const runningImports = new Map<string, RunningImport>()

/** True while this server is importing the recording. */
export function isImporting(id: string): boolean {
  return runningImports.has(id)
}
