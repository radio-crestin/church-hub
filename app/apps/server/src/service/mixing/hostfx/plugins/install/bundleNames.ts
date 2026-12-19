import type { BundleFile } from './bundleFile'

/** The plug-ins the files make up, by name ("Reverb.vst3"). */
export function bundleNames(files: BundleFile[]): string[] {
  return [...new Set(files.map((file) => file.path.split('/')[0] as string))]
}
