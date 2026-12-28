import type { SourceRecording } from './types'

/** What tells a recording's sound from another's, or from its own once it changed: its folder and how much there is. */
export function sourceKey({
  dir,
  bytes,
}: Pick<SourceRecording, 'dir' | 'bytes'>): string {
  return `${bytes}:${dir}`
}
