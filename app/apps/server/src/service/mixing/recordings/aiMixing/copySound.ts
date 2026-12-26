import { open } from 'node:fs/promises'

import type { WavInfo } from '../analysis/types'
import { wavHeader } from '../import/wavHeader'

const BLOCK_BYTES = 4 * 1024 * 1024

/**
 * Copies a track's samples, byte for byte, under a header of Church Hub's own (AI Mixing's can be wrong: a crash, a
 * take over 4 GB). `beforeBlock` runs ahead of each block and may wait; `signal` stops it there.
 */
export async function copySound(
  from: { path: string; wav: WavInfo },
  to: string,
  {
    beforeBlock,
    onBytes,
    signal,
  }: {
    beforeBlock: () => Promise<void>
    onBytes: (bytes: number) => void
    signal: AbortSignal
  },
): Promise<void> {
  const { sampleRate, bitDepth, dataOffset, dataBytes } = from.wav
  await using source = await open(from.path, 'r')
  await using target = await open(to, 'w')
  await target.writeFile(wavHeader(sampleRate, dataBytes, bitDepth))
  const block = Buffer.allocUnsafe(BLOCK_BYTES)
  for (let done = 0; done < dataBytes; ) {
    await beforeBlock()
    if (signal.aborted) return
    const { bytesRead } = await source.read(
      block,
      0,
      Math.min(BLOCK_BYTES, dataBytes - done),
      dataOffset + done,
    )
    if (bytesRead === 0) throw new Error(`${from.path} ended early`)
    await target.writeFile(block.subarray(0, bytesRead))
    done += bytesRead
    onBytes(bytesRead)
  }
}
