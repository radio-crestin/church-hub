/**
 * How long a page opened before its first screen is in the cache waits for
 * it, keeping the page it leaves on screen meanwhile. On the church
 * computer that is a few milliseconds; on a slow phone link the page opens
 * at this bound and the rest fills in.
 */
export const FIRST_SCREEN_WAIT_MS = 400

/**
 * What `load` gives, if it gives it within the first-screen wait; undefined
 * after that (it keeps loading) or when it fails.
 */
export async function withinFirstScreenWait<T>(
  load: Promise<T>,
): Promise<T | undefined> {
  let timer: number | undefined
  const bound = new Promise<undefined>((resolve) => {
    timer = window.setTimeout(resolve, FIRST_SCREEN_WAIT_MS)
  })
  try {
    return await Promise.race([load.catch(() => undefined), bound])
  } finally {
    clearTimeout(timer)
  }
}
