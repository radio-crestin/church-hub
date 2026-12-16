export type ShareOutcome = 'shared' | 'cancelled' | 'unavailable'

/**
 * Opens the phone's share sheet with the file (Save to Files, Print, Mail…).
 * A phone app's webview can't download through a link, so this is how a
 * file leaves it. 'unavailable' when the webview can't share files, as
 * Android's WebView can't.
 */
export async function shareFileOnPhone(file: File): Promise<ShareOutcome> {
  if (!navigator.canShare?.({ files: [file] })) return 'unavailable'
  try {
    await navigator.share({ files: [file], title: file.name })
    return 'shared'
  } catch (error) {
    if (!(error instanceof DOMException)) throw error
    if (error.name === 'AbortError') return 'cancelled'
    // The tap's user activation ran out while the file was being made.
    if (error.name === 'NotAllowedError') return 'unavailable'
    throw error
  }
}
