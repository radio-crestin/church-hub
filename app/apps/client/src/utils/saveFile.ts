import { isMobile, isTauri } from '~/config'
import { downloadInBrowser } from './downloadInBrowser'
import { saveWithDesktopDialog } from './saveWithDesktopDialog'
import { saveWithPhoneDialog } from './saveWithPhoneDialog'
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
 * Hands a file to the user: the share sheet in the phone app (its own save
 * dialog where the webview can't share files), the native save dialog in the
 * desktop app (the shell writes the file), a download in the browser.
 *
 * Returns where the file went (its path in the apps, its name in the
 * browser), or null when the user dismissed the dialog or the share sheet.
 */
export async function saveFile({
  content,
  defaultFilename,
  filterName,
  extensions,
  mimeType,
}: SaveFileOptions): Promise<string | null> {
  const bytes =
    typeof content === 'string' ? new TextEncoder().encode(content) : content
  const file = new File([bytes.slice()], defaultFilename, { type: mimeType })

  const dialog = { bytes, defaultFilename, filterName, extensions }
  if (isMobile()) {
    const shared = await shareFileOnPhone(file)
    if (shared !== 'unavailable') return shared === 'shared' ? file.name : null
    return saveWithPhoneDialog(dialog)
  }
  if (isTauri()) return saveWithDesktopDialog(dialog)
  downloadInBrowser(file, defaultFilename)
  return defaultFilename
}
