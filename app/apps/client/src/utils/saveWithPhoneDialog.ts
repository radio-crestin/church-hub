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
 * Returns the path saved to, or null when the dialog was dismissed.
 */
export async function saveWithPhoneDialog({
  bytes,
  defaultFilename,
  filterName,
  extensions,
}: SaveWithPhoneDialogOptions): Promise<string | null> {
  const { save } = await import('@tauri-apps/plugin-dialog')
  const { writeFile } = await import('@tauri-apps/plugin-fs')

  const path = await save({
    defaultPath: defaultFilename,
    filters: [{ name: filterName, extensions }],
  })
  if (!path) return null

  await writeFile(path, bytes)
  return path
}
