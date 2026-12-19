/** One file of a plug-in to write, by its path under the plug-in folder ("Reverb.vst3/Contents/…"). */
export interface BundleFile {
  path: string
  /** The bytes; for a link, its target. */
  data: Buffer
  /** Unix permissions (0o755 for a program), when the archive kept them. */
  mode?: number
  link?: boolean
}
