import type { ScreenshotName } from '../../screenshots'
import { PHONE_CURSOR, type ProjectedSlide } from '../../tour'

/** Where a finger taps a phone's screenshot, as a share of it. */
export interface Point {
  x: number
  y: number
}

/** A device in a chapter's room, with what it shows. */
export type Device =
  | { kind: 'computer'; screen: ScreenshotName }
  | { kind: 'projector'; slide: Exclude<ProjectedSlide, null> }
  | { kind: 'monitor'; screen: ScreenshotName }
  | {
      kind: 'phone'
      screen: ScreenshotName
      /** Its status bar's clock: the chapter's hour. */
      time: string
      tap?: Point
    }
  | { kind: 'youtube'; time: string }

/** How a room places its devices (src/styles/story-scene.css). */
export type Layout =
  | 'computer'
  | 'computer-projector'
  | 'phone-projector'
  | 'monitor'
  | 'computer-phone'
  | 'stream'
  | 'phone'

export interface ChapterScene {
  /** Its anchor: the header's Product menu links some (nav/navGroups.ts). */
  id: string
  layout: Layout
  /**
   * Back to front. story.chapters[].screens describes them in this order,
   * all but YouTube's player, which describes itself.
   */
  devices: Device[]
}

/** The church day, in the order of story.chapters in landing.json. */
export const CHAPTERS: ChapterScene[] = [
  {
    id: 'story-programs',
    layout: 'computer',
    devices: [{ kind: 'computer', screen: 'program' }],
  },
  {
    id: 'story-phones',
    layout: 'phone-projector',
    devices: [
      { kind: 'projector', slide: 'chorus' },
      { kind: 'phone', screen: 'phone-songs', time: '9:45', tap: PHONE_CURSOR },
    ],
  },
  {
    id: 'story-screens',
    layout: 'computer-projector',
    devices: [
      { kind: 'computer', screen: 'control-room-live' },
      { kind: 'projector', slide: 'verse1' },
    ],
  },
  {
    id: 'story-songs',
    layout: 'computer',
    devices: [{ kind: 'computer', screen: 'songs-search' }],
  },
  {
    id: 'story-stage',
    layout: 'monitor',
    devices: [{ kind: 'monitor', screen: 'stage-screen' }],
  },
  {
    id: 'story-bible',
    layout: 'computer-projector',
    devices: [
      { kind: 'computer', screen: 'bible-search' },
      { kind: 'projector', slide: 'bible' },
    ],
  },
  {
    id: 'story-translation',
    layout: 'computer-phone',
    devices: [
      { kind: 'computer', screen: 'live-translation' },
      { kind: 'phone', screen: 'listener', time: '10:45' },
    ],
  },
  {
    id: 'story-live',
    layout: 'stream',
    devices: [
      { kind: 'projector', slide: 'bible' },
      { kind: 'computer', screen: 'livestream-scenes' },
      { kind: 'youtube', time: '10:50' },
    ],
  },
  {
    id: 'story-history',
    layout: 'phone',
    devices: [{ kind: 'phone', screen: 'songs-sung', time: '12:30' }],
  },
]
