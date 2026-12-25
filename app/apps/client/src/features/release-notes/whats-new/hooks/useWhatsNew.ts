import { skipToken, useQuery } from '@tanstack/react-query'
import { useTranslation } from 'react-i18next'

import { writtenLanguage } from '../../service/writtenLanguage'
import type { Highlight, WrittenNotes, WrittenNotesLanguage } from '../../types'
import { fetchReleaseNotes } from '../service/fetchReleaseNotes'
import { readBundledNotes } from '../service/readBundledNotes'

/** What the "What's new" window shows of a version, in the app's language. */
export interface WhatsNew {
  version: string
  language: WrittenNotesLanguage
  highlights: Highlight[]
  /** Null for a version with no video. */
  videoSeconds: number | null
}

/**
 * A version's highlights: the build's own at once, then its GitHub
 * release's. `whatsNew` is null while they are looked for (`isPending`) and
 * for a version that has none.
 */
export function useWhatsNew(version: string | null | undefined) {
  const { i18n } = useTranslation()
  const language = writtenLanguage(i18n.language)
  const bundled = useQuery({
    queryKey: ['whats-new', version, 'bundled'],
    queryFn: version ? () => readBundledNotes(version) : skipToken,
    staleTime: Number.POSITIVE_INFINITY,
  })
  const released = useQuery({
    queryKey: ['whats-new', version, 'release'],
    queryFn: version ? () => fetchReleaseNotes(version) : skipToken,
    staleTime: 30 * 60 * 1000,
    retry: false,
  })

  const inLanguage = (notes: WrittenNotes | null | undefined) =>
    notes?.[language].highlights?.length ? notes[language] : null
  const notes = inLanguage(released.data) ?? inLanguage(bundled.data)
  const whatsNew: WhatsNew | null =
    version && notes?.highlights
      ? {
          version,
          language,
          highlights: notes.highlights,
          videoSeconds: notes.videoSeconds ?? null,
        }
      : null
  return {
    whatsNew,
    isPending: whatsNew === null && (bundled.isLoading || released.isLoading),
  }
}
