import { invoke } from '@tauri-apps/api/core'

const LAST_FOLDER_KEY = 'church-hub-last-save-folder'

interface SaveWithDesktopDialogOptions {
  bytes: Uint8Array
  defaultFilename: string
  filterName: string
  extensions: string[]
}

/** The folder of a picked path; a drive root keeps its separator (`C:\\`). */
function folderOf(path: string): string | null {
  const end = Math.max(path.lastIndexOf('/'), path.lastIndexOf('\\'))
  if (end <= 0) return null
  const folder = path.slice(0, end)
  return /^[A-Za-z]:$/.test(folder) ? path.slice(0, end + 1) : folder
}

/**
 * Hands the file to the desktop shell, which asks where to save it through
 * the native dialog (opened in the folder used last) and writes it only there
 * (save_file_with_dialog, app/tauri/src/save_file.rs).
 *
 * Returns false when the dialog was dismissed.
 */
export async function saveWithDesktopDialog({
  bytes,
  defaultFilename,
  filterName,
  extensions,
}: SaveWithDesktopDialogOptions): Promise<boolean> {
  const request = {
    suggestedName: defaultFilename,
    filterName,
    extensions,
    directory: localStorage.getItem(LAST_FOLDER_KEY),
  }
  const path = await invoke<string | null>('save_file_with_dialog', bytes, {
    headers: { 'x-save-file': encodeURIComponent(JSON.stringify(request)) },
  })
  if (!path) return false

  const folder = folderOf(path)
  if (folder) localStorage.setItem(LAST_FOLDER_KEY, folder)
  return true
}
