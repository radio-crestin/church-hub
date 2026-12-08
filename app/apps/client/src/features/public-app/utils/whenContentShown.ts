const CONTENT_MARK = 'church-hub:content'

/**
 * Resolves once the page marked its content on screen (markStep), or after
 * `maxWaitMs` for a page that never does (a screen link's display, a
 * start that failed).
 */
export function whenContentShown(maxWaitMs: number): Promise<void> {
  return new Promise((resolve) => {
    const observer = new PerformanceObserver((list) => {
      if (list.getEntriesByName(CONTENT_MARK).length === 0) return
      done()
    })
    const timer = setTimeout(done, maxWaitMs)
    function done() {
      observer.disconnect()
      clearTimeout(timer)
      resolve()
    }
    // Buffered: a mark made before this call counts too.
    observer.observe({ type: 'mark', buffered: true })
  })
}
