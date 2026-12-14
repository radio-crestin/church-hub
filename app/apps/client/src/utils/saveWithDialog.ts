const LAST_FOLDER_KEY = 'church-hub-last-save-folder'

interface SaveWithDialogOptions {
  bytes: Uint8Array
  defaultFilename: string
  filterName: string
  extensions: string[]
}

function folderOf(path: string): string | null {
  const end = Math.max(path.lastIndexOf('/'), path.lastIndexOf('\\'))
  return end > 0 ? path.slice(0, end) : null
}

/**
 * Asks where to save through the app's native save dialog, opened in the
 * folder used last, and writes the file there. The shell lets a window write
 * only the path its dialog picked (capabilities in app/tauri/capabilities).
 *
 * Returns false when the dialog was dismissed.
 */
export async function saveWithDialog({
  bytes,
  defaultFilename,
  filterName,
  extensions,
}: SaveWithDialogOptions): Promise<boolean> {
  const { save } = await import('@tauri-apps/plugin-dialog')
  const { writeFile } = await import('@tauri-apps/plugin-fs')

  const lastFolder = localStorage.getItem(LAST_FOLDER_KEY)
  const path = await save({
    defaultPath: lastFolder
      ? `${lastFolder}/${defaultFilename}`
      : defaultFilename,
    filters: [{ name: filterName, extensions }],
  })
  if (!path) return false

  await writeFile(path, bytes)

  const folder = folderOf(path)
  if (folder) localStorage.setItem(LAST_FOLDER_KEY, folder)
  return true
}
