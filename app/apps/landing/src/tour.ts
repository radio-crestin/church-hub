import type { ScreenshotName } from './screenshots'

/** What the church's screen shows: a slide of the song, the verse, or nothing yet. */
export type ProjectedSlide = 'verse1' | 'chorus' | 'verse2' | 'bible' | null

export interface TourStep {
  /** The app in the window at this step: a real screenshot. */
  screen: ScreenshotName
  /**
   * Where the operator clicks for it, as a share of the screen (targets.json
   * of the shots); none when the phone in their hand does it.
   */
  cursor?: { x: number; y: number }
  slide: ProjectedSlide
  /** The phone this step shows: the operator's remote, or the live stream people watch. */
  phone?: 'remote' | 'youtube'
}

/**
 * The hero's tour, step by step; its captions are stage.steps in landing.json,
 * in the same order. The cursor positions come from the screenshot script's
 * targets.json (app/apps/client/scripts/readme-screenshots.ts), Romanian light;
 * the live stream's (its current scene) was read off the shot.
 */
export const TOUR_STEPS: TourStep[] = [
  { screen: 'app-songs', cursor: { x: 0.0776, y: 0.6067 }, slide: null },
  { screen: 'app-search', cursor: { x: 0.3649, y: 0.11 }, slide: null },
  { screen: 'app-slide-0', cursor: { x: 0.3023, y: 0.2013 }, slide: 'verse1' },
  { screen: 'app-slide-1', cursor: { x: 0.6172, y: 0.5922 }, slide: 'chorus' },
  { screen: 'app-slide-2', cursor: { x: 0.6172, y: 0.5922 }, slide: 'verse2' },
  {
    screen: 'app-slide-3',
    slide: 'chorus',
    phone: 'remote',
  },
  { screen: 'app-bible', cursor: { x: 0.2773, y: 0.11 }, slide: 'bible' },
  {
    screen: 'app-live',
    cursor: { x: 0.877, y: 0.278 },
    slide: 'bible',
    phone: 'youtube',
  },
]

/** Where the phone's Next is, on its screenshot (phone-songs). */
export const PHONE_CURSOR = { x: 0.8974, y: 0.8957 }

/** Where the tour's pointer waits before its first click: the middle of the app. */
export const POINTER_REST = { x: 0.62, y: 0.64 }

/**
 * How long a step stays while the tour plays: about 1.6 s for its click to
 * land, then its caption's reading time, 3.2 to 5.2 s in all.
 */
export const stepMs = (caption: string) =>
  Math.min(5200, Math.max(3200, 1600 + caption.length * 30))
