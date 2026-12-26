/** Where on the screen a countdown stands. */
export const COUNTDOWN_PLACES = [
  'top-left',
  'top',
  'top-right',
  'left',
  'center',
  'right',
  'bottom-left',
  'bottom',
  'bottom-right',
] as const
export type CountdownPlace = (typeof COUNTDOWN_PLACES)[number]

/**
 * What happens when a countdown reaches zero: `message` shows its message,
 * `continue` goes on (a slide of its own: to the next slide; one over the
 * slides: it goes away and they go on), `clear` empties the screens, `stay`
 * keeps 00:00.
 */
export const COUNTDOWN_ENDINGS = [
  'message',
  'continue',
  'clear',
  'stay',
] as const
export type CountdownEnding = (typeof COUNTDOWN_ENDINGS)[number]

/** The height of the digits, in % of the screen's height. */
export const COUNTDOWN_SIZE = { min: 5, max: 60 }
export const MAX_COUNTDOWN_MINUTES = 12 * 60

/** What a countdown counts to: a time of day, or some minutes from its start. */
export type CountdownGoal =
  | { until: 'time'; time: string }
  | { until: 'minutes'; minutes: number }

/** A countdown's settings: a presentation's item, or one from the Control Room. */
export type CountdownConfig = CountdownGoal & {
  /** The words above the time; '' for none. */
  title: string
  /** A slide of its own, or over the presentation's next slides. */
  display: 'slide' | 'over'
  /** The height of the digits, in % of the screen's height. */
  size: number
  place: CountdownPlace
  atZero: CountdownEnding
  /** What `atZero: 'message'` shows; plain text, its lines as typed. */
  message: string
  /** The music fades out when it reaches zero. */
  fadeMusic: boolean
}

/** A countdown on the screens, carried by the content it is shown with. */
export interface ShownCountdown {
  /** The presentation item it is; null for one from the Control Room. */
  itemId: number | null
  config: CountdownConfig
  /** When it reaches zero, by the church computer's clock (epoch ms). */
  endsAt: number
  /** The time left while it is paused; null while it runs. */
  pausedMs: number | null
  /** It reached zero and did what was chosen, or was stopped; null before. */
  ended: 'zero' | 'stopped' | null
}

/** A change to the countdown on the screens (PATCH /api/countdown). */
export interface ChangeCountdownInput {
  config?: unknown
  paused?: boolean
  addSeconds?: number
}
