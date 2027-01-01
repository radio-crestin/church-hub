import type { LucideIcon } from 'lucide-react'
import type { ReactNode } from 'react'

import type { WebPageError } from '~/features/presentation/web-page'
import type { MediaItemType } from '../media-items/types'
import type { AddToScheduleInput, SlideTemplate } from '../types'

interface ResultRow {
  /** The same for the same thing, however the list changes around it. */
  key: string
  icon: LucideIcon
  title: string
  detail?: string
}

/** A kind of item: choosing it opens the window it is made in. */
export interface AddItemKind extends ResultRow {
  opens: () => void
  /** It opens in the add window itself: the song library. */
  staysHere?: boolean
}

/** Something found by what was typed: choosing it adds it. */
export interface AddItemMatch extends ResultRow {
  /** What adds it; null for a web address that isn't found, or refused. */
  adds: AddToScheduleInput | null
  preview: ReactNode
  /** A song's musical key. */
  keyLine?: string | null
  /** A web address being looked up. */
  isTrying?: boolean
  /** What is wrong with a web address. */
  problem?: WebPageError | null
}

export type AddItemResult = AddItemKind | AddItemMatch

export interface AddItemGroup {
  id: string
  /** Its heading; none for the kinds while nothing is typed. */
  label?: string
  results: AddItemResult[]
}

/** The windows the kinds open; one left out isn't offered. */
export interface AddItemWindows {
  onAddSlide: (template: SlideTemplate) => void
  /** A blank screen, and what it says in the list. */
  onAddBlankScreen?: () => void
  onAddScene?: () => void
  /** A music, video, verses, countdown or web page item: its settings. */
  onAddMedia?: (type: MediaItemType) => void
  /** A Slides item: added with one title slide. */
  onAddDeck?: () => void
  /** A Slides item from a PowerPoint file the operator picks. */
  onImportPptx?: () => void
  /** Another presentation, played in its place. */
  onAddProgram?: () => void
}
