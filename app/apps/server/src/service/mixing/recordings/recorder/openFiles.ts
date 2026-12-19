/**
 * Recordings whose files the audio process holds open: from the start until `record.finished`, which comes after
 * the stop answered (the disk sync runs after it), or until the audio process stops. Windows can't remove a folder
 * with an open file, so a delete waits for them (filesClosedOf).
 */
const open = new Map<string, { closed: Promise<void>; close: () => void }>()

/** The audio process opened the recording's files. */
export function filesOpened(id: string): void {
  let close = () => {}
  const closed = new Promise<void>((resolve) => {
    close = resolve
  })
  open.set(id, { closed, close })
}

/** The audio process closed the recording's files (or stopped): whoever waits for them goes on. */
export function filesReleased(id?: string): void {
  for (const [key, files] of open) {
    if (id !== undefined && key !== id) continue
    files.close()
    open.delete(key)
  }
}

/** Settles once the recording's files are closed, or after `timeoutMs` (a disk that never answers). */
export async function filesClosedOf(
  id: string,
  timeoutMs = 15_000,
): Promise<void> {
  const files = open.get(id)
  if (!files) return
  let timer: ReturnType<typeof setTimeout> | undefined
  await Promise.race([
    files.closed,
    new Promise<void>((resolve) => {
      timer = setTimeout(resolve, timeoutMs)
    }),
  ])
  clearTimeout(timer)
}
