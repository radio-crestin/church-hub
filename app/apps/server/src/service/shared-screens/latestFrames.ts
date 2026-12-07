import type { SharedScreenFrame } from './buildSnapshot'

/** Each shared screen's newest frame, by channel: what a new viewer starts from. */
const frames = new Map<string, SharedScreenFrame>()

export const latestFrame = (channel: string) => frames.get(channel) ?? null

export function setLatestFrame(channel: string, frame: SharedScreenFrame) {
  frames.set(channel, frame)
}

export function forgetFrame(channel: string) {
  frames.delete(channel)
}
