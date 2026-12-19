import { join } from 'node:path'

import { fileHasSha256 } from './fileHasSha256'
import { runtimeFileSha256 } from './runtimeFileSha256'
import type { RuntimeFile } from './voiceIsolatorPackages'

/** Whether an ONNX Runtime file is in `runtimeDir`, whole and the pinned one. */
export function runtimeFileReady(
  runtimeDir: string,
  file: RuntimeFile,
): boolean {
  return fileHasSha256(join(runtimeDir, file.name), runtimeFileSha256(file))
}
