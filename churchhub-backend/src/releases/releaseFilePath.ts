import type { StoredFile } from './types'

/** Where a stored file is under `releases/files/`: its content, then its name. */
export function releaseFilePath(file: Pick<StoredFile, 'sha256' | 'storedAs'>): string {
  return `${file.sha256}/${file.storedAs}`
}
