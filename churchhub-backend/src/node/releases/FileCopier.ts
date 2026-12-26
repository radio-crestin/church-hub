import type { StoredFile } from '../../releases/types'
import { releaseFilePath } from '../../releases/releaseFilePath'
import { Attempts } from './Attempts'
import { downloadFile } from './github/downloadFile'
import type { PublishedFile } from './github/publishedRelease'
import type { ReleaseSettings } from './releaseSettings'
import type { ReleaseStore } from './releaseStore'

const MINUTE_MS = 60 * 1000

/** Copies releases' files to the bucket: each content once, however many names or releases have it. */
export class FileCopier {
  private readonly attempts = new Attempts(5 * MINUTE_MS, 6 * 60 * MINUTE_MS)
  /** The name each stored content has, by its SHA-256. */
  private storedAs = new Map<string, string>()

  constructor(
    private readonly settings: ReleaseSettings,
    private readonly store: ReleaseStore
  ) {}

  /** Looks again at what the bucket holds: a file gone from it is copied again. */
  async refresh(): Promise<void> {
    const paths = await this.store.list()
    this.storedAs = new Map(paths.map((path) => path.split('/') as [string, string]))
  }

  /** The release's files, each stored: throws when one could not be copied. */
  async copy(tag: string, files: PublishedFile[]): Promise<Record<string, StoredFile>> {
    const stored: Record<string, StoredFile> = {}
    for (const { name, sha256, size } of files) {
      const storedAs = this.storedAs.get(sha256) ?? fullestName(files, sha256)
      stored[name] = { sha256, size, storedAs }
      if (this.storedAs.has(sha256)) continue
      await this.attempts.try(releaseFilePath(stored[name]), async () =>
        this.store.save(stored[name], await downloadFile(this.settings, tag, { name, size }))
      )
      this.storedAs.set(sha256, storedAs)
      console.log(`[releases] ${tag}/${name} copied (${Math.ceil(size / 1e6)} MB)`)
    }
    return stored
  }
}

/** Of the names one content has in a release, the one people should see: with its version, if any. */
function fullestName(files: PublishedFile[], sha256: string): string {
  const names = files.filter((file) => file.sha256 === sha256).map(({ name }) => name)
  return names.find((name) => name.includes('-v-')) ?? names[0]
}
