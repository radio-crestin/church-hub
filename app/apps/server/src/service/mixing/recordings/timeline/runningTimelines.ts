import type { TimelineCapture } from './TimelineCapture'

/** The mixer timelines capturing now, by recording id. */
export const runningTimelines = new Map<string, TimelineCapture>()
