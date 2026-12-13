/** A path from the root of a disk, a share or a home folder. */
const FOLDER_PATH = /^(?:[A-Za-z]:[\\/]|[\\/]|~[\\/])/

/**
 * A song's file name, without the folders it was in on the machine the
 * fixtures were dumped from ("C:\Users\…\Cântare.pptx" → "Cântare.pptx").
 */
export function fileNameOnly(name: string): string {
  return FOLDER_PATH.test(name) ? (name.split(/[\\/]/).pop() ?? name) : name
}
