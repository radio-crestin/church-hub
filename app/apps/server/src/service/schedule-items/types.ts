import type { CountdownConfig } from '../countdown/types'
import type { SlideDeck } from '../slides-deck/types'
import type { WebPageConfig } from '../web-pages/types'

/** Music: a folder or a playlist of the Music page, or tracks picked by hand. */
export type MusicItemConfig = (
  | { source: 'folder'; folderId: number }
  | { source: 'playlist'; playlistId: number }
  | { source: 'tracks'; fileIds: number[] }
) & {
  /** A new random order each time it starts; else the library's order. */
  shuffle: boolean
}

/**
 * Video: one from the video library, or a random one each time. Shown full
 * screen as a step (once, or `loop`ed for the item's time), or, as
 * `background`, looping behind the steps after it, with no step of its own.
 */
export type VideoItemConfig = (
  | { source: 'file'; mediaId: string }
  | { source: 'random' }
) & {
  loop: boolean
  background: boolean
}

/**
 * Verses: from a book, or from a topic of the bundled lists, in
 * `translationId`. `count` null shows all of a topic's passages in order; a
 * number shows that many picked at random, again on each loop (a book always
 * takes a number). Verses picked by hand are a Versete Biblice slide, whose
 * `VerseteItemConfig` can show some of them at random the same way.
 */
export type VersesItemConfig = (
  | { source: 'book'; bookCode: string }
  | { source: 'topic'; topicKey: string }
) & {
  translationId: number
  count: number | null
}

/** A Versete Biblice slide: null shows all its passages in order. */
export interface VerseteItemConfig {
  count: number | null
}

/** The item types that are only their settings. */
export type MediaItemType =
  | 'music'
  | 'video'
  | 'verses'
  | 'countdown'
  | 'web_page'

/**
 * `versete`: a Versete Biblice slide (how many of its passages it shows);
 * `slides`: a Slides item's deck.
 */
export type ConfigurableItemType = MediaItemType | 'versete' | 'slides'

export type ItemConfig = ItemConfigs[ConfigurableItemType]

export interface ItemConfigs {
  web_page: WebPageConfig
  music: MusicItemConfig
  video: VideoItemConfig
  verses: VersesItemConfig
  /** A countdown to the service (service/countdown). */
  countdown: CountdownConfig
  versete: VerseteItemConfig
  slides: SlideDeck
}

/** What a music item plays, as the list shows it. */
export interface ScheduleMusicSummary {
  /** The folder's name; null for a playlist, or tracks picked by hand. */
  folderName: string | null
  /** The playlist's name; null for anything else. */
  playlistName: string | null
  trackCount: number
}

/** The video a video item shows this run. */
export interface ScheduleVideoPick {
  mediaId: string
  url: string
  /** How long it plays; null when it can't be read ahead (a WebM). */
  seconds: number | null
}
