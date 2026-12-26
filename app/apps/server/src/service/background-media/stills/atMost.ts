/** Runs the jobs given to it at most `limit` at a time, in order. */
export function atMost(limit: number) {
  const waiting: Array<() => void> = []
  let running = 0
  return async <T>(job: () => Promise<T>): Promise<T> => {
    if (running >= limit) {
      await new Promise<void>((resolve) => waiting.push(resolve))
    } else {
      running++
    }
    try {
      return await job()
    } finally {
      const next = waiting.shift()
      if (next) next()
      else running--
    }
  }
}
