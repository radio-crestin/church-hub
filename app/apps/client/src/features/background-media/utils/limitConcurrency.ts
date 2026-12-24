/** A job this slow (a file that never answers) stops holding up the others. */
const SLOW_JOB_MS = 10_000

/** Runs the jobs given to it at most `limit` at a time, in order. */
export function limitConcurrency(
  limit: number,
): <T>(job: () => Promise<T>) => Promise<T> {
  const waiting: (() => void)[] = []
  let running = 0

  const next = () => {
    while (running < limit && waiting.length > 0) {
      running++
      waiting.shift()?.()
    }
  }

  return (job) =>
    new Promise((resolve, reject) => {
      waiting.push(() => {
        let done = false
        const release = () => {
          if (done) return
          done = true
          clearTimeout(slow)
          running--
          next()
        }
        const slow = setTimeout(release, SLOW_JOB_MS)
        job().then(resolve, reject).finally(release)
      })
      next()
    })
}
