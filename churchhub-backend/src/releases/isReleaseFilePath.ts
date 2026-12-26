const FILE_PATH = /^[0-9a-f]{64}\/[A-Za-z0-9][A-Za-z0-9._-]{0,127}$/

/** Whether `path` names one stored file (`<sha256>/<name>`): what may be read, and what may be deleted. */
export function isReleaseFilePath(path: string): boolean {
  return FILE_PATH.test(path)
}
