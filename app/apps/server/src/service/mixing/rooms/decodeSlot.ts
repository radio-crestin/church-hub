/** Picture decodes FFmpeg runs at once: each can take hundreds of MB. */
const MAX_DECODES = 2

let running = 0
const waiting: (() => void)[] = []

/** Waits for a free decode slot; call the returned function when the decode ends. */
export async function decodeSlot(): Promise<() => void> {
  if (running >= MAX_DECODES) {
    await new Promise<void>((resolve) => waiting.push(resolve))
  } else {
    running++
  }
  return () => {
    const next = waiting.shift()
    if (next) next()
    else running--
  }
}
