import { join } from 'node:path'

import {
  onnxRuntimeFiles,
  VOICE_ISOLATOR_WEIGHTS,
} from './voiceIsolatorPackages'
import { getDataDir } from '../../../../utils/paths'

/** Where the voice isolator's downloads go, under the app's data folder; `ortLibPath` is null where there is no build. */
export function voiceIsolatorPaths() {
  const dir = join(getDataDir(), 'mixing', 'hostfx', 'voice-isolator')
  const library = onnxRuntimeFiles()[0]
  return {
    dir,
    modelPath: join(dir, VOICE_ISOLATOR_WEIGHTS.file),
    runtimeDir: join(dir, 'onnxruntime'),
    ortLibPath: library ? join(dir, 'onnxruntime', library.name) : null,
  }
}
