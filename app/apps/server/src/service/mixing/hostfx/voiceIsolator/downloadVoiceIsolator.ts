import { existsSync } from 'node:fs'
import { mkdir, readFile, rm, writeFile } from 'node:fs/promises'
import { join } from 'node:path'

import { downloadPinned } from './downloadPinned'
import {
  ONNX_RUNTIME_PACKAGES,
  onnxRuntimeFiles,
  VOICE_ISOLATOR_WEIGHTS,
} from './voiceIsolatorPackages'
import { voiceIsolatorPaths } from './voiceIsolatorPaths'
import { zipEntry } from './zipEntry'
import { mixingLogger } from '../../logger'

/**
 * Downloads the weights and this computer's ONNX Runtime files into the data
 * folder, each checked against its pinned SHA-256; what is already there is
 * kept. An e2e server (the fake engine) downloads nothing: it writes empty
 * stand-ins.
 */
export async function downloadVoiceIsolator(): Promise<void> {
  const paths = voiceIsolatorPaths()
  const files = onnxRuntimeFiles()
  if (!files.length)
    throw new Error('ONNX Runtime has no build for this computer')
  await mkdir(paths.runtimeDir, { recursive: true })
  if (process.env.CHURCH_HUB_TEST_FAKE_AUDIO === 'true') {
    await writeFile(paths.modelPath, '')
    for (const file of files)
      await writeFile(join(paths.runtimeDir, file.name), '')
    return
  }
  if (!existsSync(paths.modelPath)) {
    mixingLogger.info('Host FX: downloading the voice isolator model')
    await downloadPinned(VOICE_ISOLATOR_WEIGHTS, paths.modelPath)
  }
  for (const from of new Set(files.map((f) => f.from))) {
    const wanted = files.filter(
      (f) => f.from === from && !existsSync(join(paths.runtimeDir, f.name)),
    )
    if (!wanted.length) continue
    const pkg = ONNX_RUNTIME_PACKAGES[from]
    const nupkg = join(paths.dir, `${pkg.sha256}.nupkg`)
    mixingLogger.info('Host FX: downloading ONNX Runtime', { url: pkg.url })
    await downloadPinned(pkg, nupkg)
    const zip = await readFile(nupkg)
    for (const file of wanted) {
      await writeFile(
        join(paths.runtimeDir, file.name),
        zipEntry(zip, file.entry),
      )
    }
    await rm(nupkg, { force: true })
  }
}
