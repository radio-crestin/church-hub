/**
 * Running as an installed web app (its own window, a home-screen icon), not
 * in a browser tab. iOS Safari says so with `navigator.standalone`.
 */
export function isStandalone(): boolean {
  const iosStandalone = (navigator as Navigator & { standalone?: boolean })
    .standalone
  return (
    iosStandalone === true ||
    window.matchMedia('(display-mode: standalone)').matches
  )
}
