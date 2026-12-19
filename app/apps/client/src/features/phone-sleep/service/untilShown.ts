/** Resolves once the page is shown (at once when it is). */
export function untilShown(): Promise<void> {
  return new Promise((resolve) => {
    if (document.visibilityState !== 'hidden') return resolve()
    const shown = () => {
      if (document.visibilityState === 'hidden') return
      document.removeEventListener('visibilitychange', shown)
      resolve()
    }
    document.addEventListener('visibilitychange', shown)
  })
}
