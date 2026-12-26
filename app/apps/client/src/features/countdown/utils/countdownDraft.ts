import type { CountdownConfig, CountdownPlace } from '../types'

type Display = CountdownConfig['display']

interface Look {
  size: number
  place: CountdownPlace
}

/**
 * A countdown's settings while they are edited: both what it may count to and
 * the size and place of both ways to show it are kept, so switching between
 * them loses nothing.
 */
export interface CountdownDraft
  extends Pick<
    CountdownConfig,
    'title' | 'display' | 'atZero' | 'message' | 'fadeMusic'
  > {
  until: CountdownConfig['until']
  /** '' while what is typed is no time. */
  time: string
  /** 0 while what is typed is no number. */
  minutes: number
  look: Record<Display, Look>
}

const NEW_LOOK: Record<Display, Look> = {
  slide: { size: 38, place: 'center' },
  over: { size: 9, place: 'bottom-right' },
}

/** The sizes offered for each way to show it, in % of the screen's height. */
export const SIZE_RANGE: Record<Display, { min: number; max: number }> = {
  slide: { min: 12, max: 60 },
  over: { min: 5, max: 25 },
}

/** The settings to edit: an existing countdown's, else a new one's. */
export function toDraft(
  config: CountdownConfig | null | undefined,
  words: { title: string; message: string },
): CountdownDraft {
  return {
    until: config?.until ?? 'time',
    time: config?.until === 'time' ? config.time : '10:00',
    minutes: config?.until === 'minutes' ? config.minutes : 10,
    title: config?.title ?? words.title,
    display: config?.display ?? 'slide',
    atZero: config?.atZero ?? 'message',
    message: config?.message || words.message,
    fadeMusic: config?.fadeMusic ?? true,
    look: config
      ? {
          ...NEW_LOOK,
          [config.display]: { size: config.size, place: config.place },
        }
      : NEW_LOOK,
  }
}

/** The draft as settings to save; null while something in it is missing. */
export function fromDraft(draft: CountdownDraft): CountdownConfig | null {
  const { until, time, minutes, look, ...shared } = draft
  if (shared.atZero === 'message' && !shared.message.trim()) return null
  if (until === 'time' ? !time : !minutes) return null
  return {
    ...shared,
    title: shared.title.trim(),
    ...look[shared.display],
    ...(until === 'time' ? { until, time } : { until, minutes }),
  }
}
