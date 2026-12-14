import { isMobile, isTauri } from '~/config'
import { downloadInBrowser } from './downloadInBrowser'
import { saveWithDialog } from './saveWithDialog'
import { shareFileOnPhone } from './shareFileOnPhone'

interface SaveFileOptions {
  content: string | Uint8Array
  defaultFilename: string
  /** Label shown for the file type in the native save dialog. */
  filterName: string
  /** Extensions offered by the native save dialog. */
  extensions: string[]
  /** MIME type of the download or the shared file. */
  mimeType: string
}

/**
 * Hands a file to the user: the share sheet in the phone app (its native
 * save dialog where the webview can't share files), the native save dialog
 * in the desktop app, a download in the browser.
 *
 * Returns false when the user dismissed the dialog or the share sheet.
 */
export async function saveFile({
  content,
  defaultFilename,
  filterName,
  extensions,
  mimeType,
}: SaveFileOptions): Promise<boolean> {
  const bytes =
    typeof content === 'string' ? new TextEncoder().encode(content) : content
  const file = new File([bytes.slice()], defaultFilename, { type: mimeType })

  if (isMobile()) {
    const shared = await shareFileOnPhone(file)
    if (shared !== 'unavailable') return shared === 'shared'
  }
  if (isTauri()) {
    return saveWithDialog({ bytes, defaultFilename, filterName, extensions })
  }
  downloadInBrowser(file, defaultFilename)
  return true
}
