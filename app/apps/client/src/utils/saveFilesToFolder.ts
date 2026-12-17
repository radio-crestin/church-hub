import { invoke } from '@tauri-apps/api/core'

import { lastSaveFolder, rememberSaveFolder } from './lastSaveFolder'

export interface FolderFile {
  /** Where the file goes inside the folder, e.g. `Category/Song.opensong`. */
  path: string
  content: Uint8Array
}

/** The files one after another, led by their list's length and the list. */
function packFiles(files: FolderFile[]): Uint8Array {
  const list = new TextEncoder().encode(
    JSON.stringify(
      files.map(({ path, content }) => ({ path, size: content.length })),
    ),
  )
  const size = files.reduce((sum, file) => sum + file.content.length, 0)
  const body = new Uint8Array(4 + list.length + size)
  new DataView(body.buffer).setUint32(0, list.length)
  body.set(list, 4)
  let offset = 4 + list.length
  for (const { content } of files) {
    body.set(content, offset)
    offset += content.length
  }
  return body
}

/**
 * Asks the desktop shell for a folder through its native dialog and has it
 * write the files there (save_files_to_folder_with_dialog,
 * app/tauri/src/file_dialogs/save_folder.rs).
 *
 * Returns the folder, or null when the dialog was dismissed.
 */
export async function saveFilesToFolder(
  files: FolderFile[],
  title: string,
): Promise<string | null> {
  const request = { title, directory: lastSaveFolder() }
  const folder = await invoke<string | null>(
    'save_files_to_folder_with_dialog',
    packFiles(files),
    {
      headers: {
        'x-save-folder': encodeURIComponent(JSON.stringify(request)),
      },
    },
  )
  if (folder) rememberSaveFolder(folder, true)
  return folder
}
