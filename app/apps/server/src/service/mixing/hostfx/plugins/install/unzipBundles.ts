import JSZip from 'jszip'

import type { BundleFile } from './bundleFile'
import { bundlePath } from './bundlePath'
import { linkStaysInside } from './linkStaysInside'
import {
  MixingInputError,
  MixingTooLargeError,
} from '../../../console/mixingErrors'
import { text } from '../../../planText/planText'

/** The most a zip may unpack to: plug-ins with sample libraries run large, a mistake larger still. */
export const PLUGIN_UNPACKED_MAX_BYTES = 4 * 1024 ** 3
const LINK = 0o120000
const TYPE = 0o170000

/**
 * The plug-ins in a zip: every `.vst3` or `.clap` in it (at any depth, with
 * what each holds), keeping macOS bundles' links and program permissions.
 * What sits outside a plug-in is left out. Refused when it holds none, or a
 * link that points out of its plug-in.
 */
export async function unzipBundles(
  zip: Buffer,
  name: string,
): Promise<BundleFile[]> {
  const archive = await JSZip.loadAsync(zip).catch(() => {
    throw new MixingInputError(
      `"${name}" isn't a zip that can be read.`,
      text('refused.pluginZip', { name }),
    )
  })
  const files: BundleFile[] = []
  let total = 0
  for (const entry of Object.values(archive.files)) {
    const path = entry.dir ? null : bundlePath(entry.name)
    if (!path) continue
    const data = await entry.async('nodebuffer')
    total += data.length
    if (total > PLUGIN_UNPACKED_MAX_BYTES) {
      throw new MixingTooLargeError(
        `"${name}" unpacks to more than ${PLUGIN_UNPACKED_MAX_BYTES / 1024 ** 3} GB.`,
      )
    }
    const permissions = Number(entry.unixPermissions ?? 0)
    const link = (permissions & TYPE) === LINK
    if (link && !linkStaysInside(path, data.toString('utf-8'))) {
      throw new MixingInputError(
        `"${name}" has a link that points out of its plug-in (${path}).`,
        text('refused.pluginZip', { name }),
      )
    }
    files.push({
      path,
      data,
      ...(permissions & 0o777 && { mode: permissions & 0o777 }),
      ...(link && { link }),
    })
  }
  if (files.length === 0) {
    throw new MixingInputError(
      `"${name}" has no .vst3 or .clap plug-in in it.`,
      text('refused.pluginZipEmpty', { name }),
    )
  }
  return files
}
