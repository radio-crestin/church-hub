import type { BatchImportInput } from '~/features/song-import'
import type { SongSource } from '../providers'
import type { CandidateDraft, DiscoveryCandidate, LackingEntry } from '../types'

/** Whether the lyrics are the source's, not changed before the import. */
function hasSourceLyrics(
  draft: CandidateDraft,
  { parsed }: DiscoveryCandidate,
): boolean {
  return (
    draft.slides.length === parsed.slides.length &&
    draft.slides.every(
      (slide, index) => slide.content === parsed.slides[index]?.htmlContent,
    )
  )
}

/** A song picked in Song discovery, as the user left it, for the batch import. */
export function toBatchSong(
  source: SongSource,
  { songId, book, theme }: LackingEntry,
  candidate: DiscoveryCandidate,
  draft: CandidateDraft,
): BatchImportInput['songs'][number] {
  // An operator can rename a candidate on its way in, and the provider itself
  // falls back to the first lyric line when the file's title is junk. Either
  // way the name the source gave the song is worth keeping: it is what someone
  // searching for the song is most likely to type.
  const sourceTitle = candidate.parsed.title.trim()
  const title = draft.title.trim()
  // The source's own lyrics follow it from now on; changed ones are the user's.
  const follows = source.origin !== 'file' && hasSourceLyrics(draft, candidate)
  const collection = source.catalogue ? (book ?? theme) : null
  return {
    title,
    alternateTitles:
      sourceTitle && sourceTitle !== title ? [sourceTitle] : undefined,
    ...(follows && { sourceId: source.id, sourceSongId: songId }),
    // The library filters its songs by tag: a catalogue's book or theme.
    ...(collection && { tagNames: [collection] }),
    slides: draft.slides.map((slide, idx) => ({
      content: slide.content,
      sortOrder: idx,
      label: slide.label ?? null,
    })),
    sourceFilename: candidate.sourceFilename,
    author: draft.metadata.author,
    copyright: draft.metadata.copyright,
    ccli: draft.metadata.ccli,
    tempo: draft.metadata.tempo,
    timeSignature: draft.metadata.timeSignature,
    theme: draft.metadata.theme,
    altTheme: draft.metadata.altTheme,
    hymnNumber: draft.metadata.hymnNumber,
    keyLine: draft.metadata.keyLine,
    presentationOrder: draft.metadata.presentationOrder,
  }
}
