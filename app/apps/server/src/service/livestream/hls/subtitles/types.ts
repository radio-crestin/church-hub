/** From `at` (epoch ms) on, the screens show `text` ('' for nothing). */
export interface TextChange {
  at: number
  text: string
}

/** One subtitle: `text` from `start` to `end` (seconds on its timeline). */
export interface Cue {
  start: number
  end: number
  text: string
}
