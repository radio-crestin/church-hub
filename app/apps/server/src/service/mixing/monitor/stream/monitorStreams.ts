import type { MonitorStream } from './types'

/** The mixes streaming now, by mixKey: one encoder each, however many listen. */
export const monitorStreams = new Map<string, MonitorStream>()
