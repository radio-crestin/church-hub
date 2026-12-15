import { invoke } from '@tauri-apps/api/core'

interface PickPathOptions {
  /** An existing file, a folder, or where to save a new file. */
  kind: 'file' | 'folder' | 'save'
  title?: string
  /** The folder the dialog opens in. */
  directory?: string | null
  suggestedName?: string
  filterName?: string
  extensions?: string[]
}

/**
 * Asks the desktop shell for a path through its native dialog, for the
 * server to read or write (pick_path_with_dialog,
 * app/tauri/src/file_dialogs/pick_path.rs). Null when dismissed.
 */
export function pickPath(options: PickPathOptions): Promise<string | null> {
  return invoke<string | null>(
    'pick_path_with_dialog',
    {},
    {
      headers: { 'x-pick-path': encodeURIComponent(JSON.stringify(options)) },
    },
  )
}
