import type { ScreenshotName } from './screenshots'

/** What the church's screen shows: a slide of the song, the verse, or nothing yet. */
export type ProjectedSlide = 'verse1' | 'chorus' | 'verse2' | 'bible' | null

export interface TourStep {
  /** The app in the window at this step: a real screenshot. */
  screen: ScreenshotName
  /** Where the operator clicks on it, as a share of the screen (targets.json of the shots). */
  cursor: { x: number; y: number }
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
  { screen: 'app-songs', cursor: { x: 0.0782, y: 0.22 }, slide: null },
  { screen: 'app-search', cursor: { x: 0.3655, y: 0.11 }, slide: null },
  { screen: 'app-slide-0', cursor: { x: 0.3032, y: 0.1924 }, slide: 'verse1' },
  { screen: 'app-slide-1', cursor: { x: 0.6223, y: 0.5888 }, slide: 'chorus' },
  { screen: 'app-slide-2', cursor: { x: 0.6223, y: 0.5888 }, slide: 'verse2' },
  {
    screen: 'app-slide-3',
    cursor: { x: 0.6223, y: 0.5888 },
    slide: 'chorus',
    phone: 'remote',
  },
  { screen: 'app-bible', cursor: { x: 0.2782, y: 0.11 }, slide: 'bible' },
  {
    screen: 'app-live',
    cursor: { x: 0.785, y: 0.18 },
    slide: 'bible',
    phone: 'youtube',
  },
]

/** Where the phone's Next is, on its screenshot (phone-songs). */
export const PHONE_CURSOR = { x: 0.7808, y: 0.9621 }

/** How long a step stays on screen while the tour plays. */
export const STEP_MS = 5200
