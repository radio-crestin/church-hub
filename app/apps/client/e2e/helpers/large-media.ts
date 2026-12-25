import { readFileSync } from 'node:fs'

import { JPEG_FIXTURE, WEBM_FIXTURE } from './background-media'

const MIB = 1024 * 1024

/** The 3 s WebM fixture made `mib` MiB large: an EBML Void element, which players skip, follows it. */
export function largeVideo(mib: number): Buffer {
  const size = Buffer.alloc(8)
  size.writeBigUInt64BE(BigInt(mib * MIB))
  // An 8-byte length's marker bit.
  size[0] = 0x01
  return Buffer.concat([
    readFileSync(WEBM_FIXTURE),
    Buffer.from([0xec]),
    size,
    Buffer.alloc(mib * MIB, 1),
  ])
}

/** The JPEG fixture made `mib` MiB large: decoders stop at its end marker. */
export const largePhoto = (mib: number): Buffer =>
  Buffer.concat([readFileSync(JPEG_FIXTURE), Buffer.alloc(mib * MIB, 1)])
