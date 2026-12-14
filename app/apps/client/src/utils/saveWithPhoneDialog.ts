interface SaveWithPhoneDialogOptions {
  bytes: Uint8Array
  defaultFilename: string
  filterName: string
  extensions: string[]
}

/**
 * Saves through the phone's own save dialog (Android's "Save to…"), for a
 * webview that can't share files. Only the phone app's bundled page may.
 *
 * Returns false when the dialog was dismissed.
 */
export async function saveWithPhoneDialog({
  bytes,
  defaultFilename,
  filterName,
  extensions,
}: SaveWithPhoneDialogOptions): Promise<boolean> {
  const { save } = await import('@tauri-apps/plugin-dialog')
  const { writeFile } = await import('@tauri-apps/plugin-fs')

  const path = await save({
    defaultPath: defaultFilename,
    filters: [{ name: filterName, extensions }],
  })
  if (!path) return false

  await writeFile(path, bytes)
  return true
}
