/**
 * Resolves once the start-up loading page is gone: hideLoadingScreen took
 * it away over a page the app drew, its own waits (`data-app-pending`)
 * over, so what shows is that page.
 */
export function whenLoadingScreenGone(): Promise<void> {
  return new Promise((resolve) => {
    const loadingScreen = document.getElementById('loading-screen')
    const holder = loadingScreen?.parentNode
    if (!loadingScreen || !holder) return resolve()
    const observer = new MutationObserver(() => {
      if (loadingScreen.isConnected) return
      observer.disconnect()
      resolve()
    })
    observer.observe(holder, { childList: true })
  })
}
