import { invoke } from '@tauri-apps/api/core'

import { lastSaveFolder, rememberSaveFolder } from './lastSaveFolder'

interface SaveWithDesktopDialogOptions {
  bytes: Uint8Array
  defaultFilename: string
  filterName: string
  extensions: string[]
}

/**
 * Hands the file to the desktop shell, which asks where to save it through
 * the native dialog (opened in the folder used last) and writes it only there
 * (save_file_with_dialog, app/tauri/src/file_dialogs/save_file.rs).
 *
 * Returns the path saved to, or null when the dialog was dismissed.
 */
export async function saveWithDesktopDialog({
  bytes,
  defaultFilename,
  filterName,
  extensions,
}: SaveWithDesktopDialogOptions): Promise<string | null> {
  const request = {
    suggestedName: defaultFilename,
    filterName,
    extensions,
    directory: lastSaveFolder(),
  }
  const path = await invoke<string | null>('save_file_with_dialog', bytes, {
    headers: { 'x-save-file': encodeURIComponent(JSON.stringify(request)) },
  })
  if (path) rememberSaveFolder(path)
  return path
}
