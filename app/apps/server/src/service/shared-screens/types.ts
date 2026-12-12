import type { PresentationState } from '../presentation/types'

/** A screen shared by a link: anyone holding it watches that screen live. */
export interface SharedScreen {
  id: string
  screenId: number
  /**
   * Opens its channel on the relay (churchhub-backend routes/sharedScreens):
   * kept on this PC only, never synced; the link holds the channel id.
   */
  publishKey: string
  /**
   * 2: its channel id is the short one (sharedScreenChannel), given when
   * the relay took it (relayTakesShortChannel). Absent on a link made before
   * short ones or on a relay before them: it keeps its v1 channel, and so
   * its long link.
   */
  channelVersion?: 2
  /** Epoch ms. */
  createdAt: number
  /** Epoch ms, or null: until revoked. */
  expiresAt: number | null
  /** Viewers go blank when the screen is hidden; else they keep the last slide. */
  followHidden: boolean
}

/** A shared screen as the app lists it: its link, never its key. */
export interface SharedScreenInfo {
  id: string
  screenId: number
  createdAt: number
  expiresAt: number | null
  followHidden: boolean
  url: string
  /** Watching now: through the relay and directly. */
  viewers: number
}

/** Where a blob stands in a snapshot: fetched once, by its content's hash. */
export interface BlobRef {
  $blob: string
}

/**
 * What a shared screen shows, whole (so a viewer that missed some catches
 * up from the newest alone), with everything large (the screen's settings,
 * its templates, a song's slides, a passage's verses) as blob references:
 * once a viewer has them, a slide change is a few hundred bytes.
 */
export interface SharedScreenSnapshot {
  v: 1
  /** The PC's run that sent it, and its order in that run: newest wins. */
  epoch: string
  seq: number
  expiresAt: number | null
  /** The screen with its configs (ScreenWithConfigs). */
  screen: string
  /** The other templates it may draw with now, by id (SlideTemplate). */
  templates: Record<string, string>
  /** The presentation state, its large parts as BlobRefs. */
  presentation: PresentationState
  /** The live OBS scene: a screen may draw with that scene's template. */
  obsScene: string | null
  /** Blobs a viewer fetches ahead: the program's other items. */
  preload: string[]
  /** Pictures and small videos it may show, to load ahead. */
  media: string[]
  /** Blobs this snapshot is the first to use, carried along (small ones). */
  inline?: Record<string, string>
  /**
   * The PC's room on the relay (shareRoom), where a viewer near the church
   * watches it directly: read from the first snapshot, as short links don't
   * carry it. Absent from PCs before them, whose links do (`p`).
   */
  room?: string
}

/** What the PC sends a viewer connected to it directly (WebRTC). */
export type DirectMessage =
  | { type: 'blob'; hash: string; text: string }
  | { type: 'snapshot'; snapshot: SharedScreenSnapshot }
  | { type: 'end'; reason: 'revoked' | 'expired' }
  /** The PC takes no more direct viewers: the relay serves this one. */
  | { type: 'busy' }
  | { type: 'ping' }

/** What a direct viewer sends: the channel it watches, the blobs it has. */
export interface WatchRequest {
  type: 'watch'
  channel: string
  have: string[]
}

/**
 * A direct viewer's first message on its video channel (share-video):
 * whether it decodes H.264 (else it takes JPEG frames). Then only `size`
 * and `keyframe`, as the church's browser screens send.
 */
export interface DirectVideoHello {
  type: 'hello'
  h264: boolean
}

/**
 * The PC on a viewer's video channel, besides the stream's own messages:
 * the share is off the screens (hidden, replaced), or as many viewers as
 * it streams to already watch it.
 */
export type DirectVideoControl = { type: 'off' } | { type: 'full' }

/** The blob texts a snapshot is built with, by hash. */
export type Blobs = Map<string, string>
