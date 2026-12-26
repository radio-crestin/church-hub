import type { AiMixingImportStatus } from './types'

let status: AiMixingImportStatus | null = null

/** The import from AI Mixing running now; null when none does. */
export const importStatus = {
  get: () => status,
  /** More recordings to bring: a new import, or added to the one running. */
  add(recordings: number, bytes: number): void {
    status ??= {
      recordings: 0,
      done: 0,
      bytes: 0,
      bytesDone: 0,
      waiting: null,
    }
    status.recordings += recordings
    status.bytes += bytes
  },
  update(changes: Partial<AiMixingImportStatus>): void {
    if (status) Object.assign(status, changes)
  },
  clear(): void {
    status = null
  },
}
