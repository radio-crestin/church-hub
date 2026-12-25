/**
 * Runs the jobs given to it at most `limit` at a time, the latest first: in
 * a long gallery that is what the page shows now, not what was scrolled
 * past. Each job ends by itself (its own time limit).
 */
export function limitConcurrency(
  limit: number,
): <T>(job: () => Promise<T>) => Promise<T> {
  const waiting: (() => void)[] = []
  let running = 0

  const next = () => {
    while (running < limit && waiting.length > 0) {
      running++
      waiting.pop()?.()
    }
  }

  return (job) =>
    new Promise((resolve, reject) => {
      waiting.push(() => {
        job()
          .then(resolve, reject)
          .finally(() => {
            running--
            next()
          })
      })
      next()
    })
}
