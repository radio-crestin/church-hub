let timer: ReturnType<typeof setTimeout> | null = null

/** The running test's one timer (waiting for the page, the recording's end); a new one replaces it. */
export function scheduleSync(ms: number, task: () => void): void {
  clearSyncTimer()
  timer = setTimeout(task, ms)
}

export function clearSyncTimer(): void {
  if (timer) clearTimeout(timer)
  timer = null
}
