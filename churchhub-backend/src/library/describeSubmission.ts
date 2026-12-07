import { parseOpenSongXml } from '@church-hub/song-formats/parseOpenSongXml'
import type { LibraryManifest } from '@church-hub/song-formats/library/types'
import { findLibraryMatches, type LibraryMatch } from './findLibraryMatches'
import type { Submission } from './types'

/** A submission as a curator reviews it: its slides and likely duplicates. */
export interface SubmissionReview {
  id: string
  submittedAt: number
  title: string
  churchName: string | null
  note: string | null
  batchSize: number
  slides: Array<{ label: string | null; text: string }>
  matches: LibraryMatch[]
}

export async function describeSubmission(
  submission: Submission,
  manifest: LibraryManifest | null
): Promise<SubmissionReview> {
  const parsed = parseOpenSongXml(submission.xml, undefined, { exactTitle: true })
  const slides = parsed.slides.map((slide) => ({
    label: slide.label ?? null,
    text: slide.text,
  }))
  return {
    id: submission.id,
    submittedAt: submission.submittedAt,
    title: submission.title,
    churchName: submission.churchName,
    note: submission.note,
    batchSize: submission.batchSize,
    slides,
    matches: await findLibraryMatches(
      manifest,
      submission.title,
      slides.map((slide) => slide.text)
    ),
  }
}
