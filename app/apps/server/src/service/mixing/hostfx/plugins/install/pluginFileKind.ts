import { MixingInputError } from '../../../console/mixingErrors'
import { text } from '../../../planText/planText'

export type PluginFileKind = 'zip' | 'vst3' | 'clap'

/** What an uploaded file is by its name: a zip of plug-ins, or one plug-in file (.vst3, .clap). */
export function pluginFileKind(name: string): PluginFileKind {
  const extension = name.toLowerCase().split('.').pop()
  if (extension === 'zip' || extension === 'vst3' || extension === 'clap')
    return extension
  throw new MixingInputError(
    `"${name}" isn't a plug-in: choose a .vst3 or .clap file, or a .zip with plug-ins in it.`,
    text('refused.pluginFile', { name }),
  )
}
