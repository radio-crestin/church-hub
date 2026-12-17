const LAST_FOLDER_KEY = 'church-hub-last-save-folder'

/** The folder of a picked path; a drive root keeps its separator (`C:\`). */
function folderOf(path: string): string | null {
  const end = Math.max(path.lastIndexOf('/'), path.lastIndexOf('\\'))
  if (end <= 0) return null
  const folder = path.slice(0, end)
  return /^[A-Za-z]:$/.test(folder) ? path.slice(0, end + 1) : folder
}

/** The folder the desktop save dialogs open in: the one used last. */
export function lastSaveFolder(): string | null {
  return localStorage.getItem(LAST_FOLDER_KEY)
}

/** Remembers the folder of a path saved to, or of a folder saved into. */
export function rememberSaveFolder(path: string, isFolder = false): void {
  const folder = isFolder ? path : folderOf(path)
  if (folder) localStorage.setItem(LAST_FOLDER_KEY, folder)
}
