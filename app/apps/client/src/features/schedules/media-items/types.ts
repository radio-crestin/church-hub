/** Mirrors the server's service/schedule-items/types.ts. */

import type { CountdownConfig } from '~/features/countdown/types'
import type { WebPageConfig } from '~/features/presentation/web-page'
import type { SlideDeck } from '~/features/slides-deck/types'

/** Music: a folder or a playlist of the Music page, or tracks picked by hand. */
export type MusicItemConfig = (
  | { source: 'folder'; folderId: number }
  | { source: 'playlist'; playlistId: number }
  | { source: 'tracks'; fileIds: number[] }
) & {
  /** A new random order each time it starts; else the library's order. */
  shuffle: boolean
}

/** Video: one from the gallery, or a random one each time. */
export type VideoItemConfig = (
  | { source: 'file'; mediaId: string }
  | { source: 'random' }
) & {
  /** Plays again from the start until the step changes. */
  loop: boolean
  /** No step of its own: loops behind the steps after it. */
  background: boolean
}

/**
 * Verses from a book, or from a topic of the bundled lists, in
 * `translationId`: all of a topic's in order (`count` null), or `count` picked
 * at random, again on each loop.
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

export type ItemConfig =
  | MusicItemConfig
  | VideoItemConfig
  | VersesItemConfig
  | VerseteItemConfig
  | CountdownConfig
  | SlideDeck
  | WebPageConfig

/** What a music item plays, as the list shows it. */
export interface ScheduleMusicSummary {
  /** The folder's name; null for a playlist, or tracks picked by hand. */
  folderName: string | null
  /** The playlist's name; an older server has none. */
  playlistName?: string | null
  trackCount: number
}

/** The video a video item shows this run. */
export interface ScheduleVideoPick {
  mediaId: string
  url: string
  /** How long it plays; null when it can't be read ahead (a WebM). */
  seconds: number | null
}

/** The new item types with settings, as the add menu offers them. */
export type MediaItemType =
  | 'music'
  | 'video'
  | 'verses'
  | 'countdown'
  | 'web_page'
