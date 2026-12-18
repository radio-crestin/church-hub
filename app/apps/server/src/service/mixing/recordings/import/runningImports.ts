/** Imports running in this server, by recording id: deleting the recording's folder cancels one. */
export const runningImports = new Set<string>()

/** True while this server is importing the recording. */
export function isImporting(id: string): boolean {
  return runningImports.has(id)
}
