const PACKET = 188
const SYNC_BYTE = 0x47

/**
 * The PTS (90 kHz) of the first video PES in an MPEG-TS segment, or null
 * when it has none. Reads only the TS packet and PES headers: the packets
 * starting a payload, their adaptation field skipped, a PES start code and
 * a video stream id (0xE0–0xEF) with a PTS.
 */
export function readFirstPts(bytes: Uint8Array): number | null {
  const byte = (index: number) => bytes[index] ?? 0
  for (let at = 0; at + PACKET <= bytes.length; at += PACKET) {
    if (byte(at) !== SYNC_BYTE) continue
    const startsPayload = (byte(at + 1) & 0x40) !== 0
    const adaptation = (byte(at + 3) >> 4) & 0x03
    if (!startsPayload || adaptation === 0x02) continue
    const pes = at + 4 + (adaptation === 0x03 ? 1 + byte(at + 4) : 0)
    if (pes + 14 > at + PACKET) continue
    const isPes = byte(pes) === 0 && byte(pes + 1) === 0 && byte(pes + 2) === 1
    const isVideo = byte(pes + 3) >= 0xe0 && byte(pes + 3) <= 0xef
    const hasPts = (byte(pes + 7) & 0x80) !== 0
    if (!isPes || !isVideo || !hasPts) continue
    // The 33-bit PTS, in five bytes with marker bits between its parts.
    const pts = pes + 9
    return (
      ((byte(pts) >> 1) & 0x07) * 2 ** 30 +
      ((byte(pts + 1) << 7) | (byte(pts + 2) >> 1)) * 2 ** 15 +
      ((byte(pts + 3) << 7) | (byte(pts + 4) >> 1))
    )
  }
  return null
}
