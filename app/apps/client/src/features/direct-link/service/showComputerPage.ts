import { setLoadingError } from '~/features/startup/loadingScreen'
import { startupText } from '~/features/startup/startupText'

/** The camera sync's flash page, opened on a phone by its link. */
const COMPUTER_PAGE = /^\/obs-sync\/[\w-]+\/$/

/**
 * A page the computer draws itself, not the app: read through the link this
 * page opened and written in its place, so what it asks goes through the
 * link too. False when this address is the app's.
 */
export async function showComputerPage(): Promise<boolean> {
  if (!COMPUTER_PAGE.test(window.location.pathname)) return false
  const response = await fetch(window.location.href, {
    // The link carries what a page asks, not what its browser adds.
    headers: { 'Accept-Language': navigator.language },
  })
  if (!response.ok) {
    setLoadingError(
      startupText('computerPageOver'),
      startupText('computerPageOverHint'),
      { label: startupText('retry'), onClick: () => window.location.reload() },
      undefined,
      false,
    )
    return true
  }
  document.open()
  document.write(await response.text())
  document.close()
  return true
}
