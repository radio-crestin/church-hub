import { existsSync } from 'node:fs'
import { mkdir, readFile, rm } from 'node:fs/promises'
import { join } from 'node:path'

import { downloadPinned } from './downloadPinned'
import { runtimeFileReady } from './runtimeFileReady'
import { standInOf } from './runtimeFileSha256'
import {
  ONNX_RUNTIME_PACKAGES,
  onnxRuntimeFiles,
  VOICE_ISOLATOR_WEIGHTS,
} from './voiceIsolatorPackages'
import { voiceIsolatorPaths } from './voiceIsolatorPaths'
import { writeAtomically } from './writeAtomically'
import { zipEntry } from './zipEntry'
import { mixingLogger } from '../../logger'
import { text } from '../../planText/planText'
import { SaidError } from '../../planText/SaidError'

/**
 * Downloads the weights and this computer's ONNX Runtime files into the data
 * folder, each checked against its pinned SHA-256 (a runtime file once
 * extracted) and given its name only whole; what is already there and
 * right is kept. An e2e server (the fake engine) downloads nothing: it
 * writes stand-ins.
 */
export async function downloadVoiceIsolator(): Promise<void> {
  const paths = voiceIsolatorPaths()
  const files = onnxRuntimeFiles()
  if (!files.length) {
    throw new SaidError(
      'ONNX Runtime has no build for this computer',
      text('install.noBuild'),
    )
  }
  await mkdir(paths.runtimeDir, { recursive: true })
  if (process.env.CHURCH_HUB_TEST_FAKE_AUDIO === 'true') {
    await writeAtomically(paths.modelPath, '')
    for (const file of files) {
      await writeAtomically(join(paths.runtimeDir, file.name), standInOf(file))
    }
    return
  }
  if (!existsSync(paths.modelPath)) {
    mixingLogger.info('Host FX: downloading the voice isolator model')
    await downloadPinned(VOICE_ISOLATOR_WEIGHTS, paths.modelPath)
  }
  for (const from of new Set(files.map((f) => f.from))) {
    const wanted = files.filter(
      (f) => f.from === from && !runtimeFileReady(paths.runtimeDir, f),
    )
    if (!wanted.length) continue
    const pkg = ONNX_RUNTIME_PACKAGES[from]
    const nupkg = join(paths.dir, `${pkg.sha256}.nupkg`)
    mixingLogger.info('Host FX: downloading ONNX Runtime', { url: pkg.url })
    await downloadPinned(pkg, nupkg)
    try {
      const zip = await readFile(nupkg)
      for (const file of wanted) {
        const data = zipEntry(zip, file.entry)
        const sum = new Bun.CryptoHasher('sha256').update(data).digest('hex')
        if (sum !== file.sha256) {
          throw new SaidError(
            `${file.entry} in ${pkg.url} has checksum ${sum}, expected ${file.sha256}`,
            text('install.damaged'),
          )
        }
        await writeAtomically(join(paths.runtimeDir, file.name), data)
      }
    } finally {
      await rm(nupkg, { force: true })
    }
  }
}
