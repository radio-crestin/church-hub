import { closeSync, fstatSync, openSync, readSync } from 'node:fs'

import type { AudioInfo, SampleLayout } from './types'

type Header = AudioInfo & SampleLayout

function readAt(fd: number, position: number, length: number): Buffer {
  const buf = Buffer.alloc(length)
  const read = readSync(fd, buf, 0, length, position)
  return buf.subarray(0, read)
}

function wavHeader(fd: number, size: number): Header | null {
  const head = readAt(fd, 0, 12)
  if (head.length < 12) return null
  const riff = head.toString('ascii', 0, 4)
  if (
    (riff !== 'RIFF' && riff !== 'RF64') ||
    head.toString('ascii', 8, 12) !== 'WAVE'
  ) {
    return null
  }
  let offset = 12
  let fmt: {
    tag: number
    channels: number
    sampleRate: number
    bits: number
    blockAlign: number
  } | null = null
  let ds64DataSize: number | null = null
  while (offset + 8 <= size) {
    const chunk = readAt(fd, offset, 8)
    const id = chunk.toString('ascii', 0, 4)
    const chunkSize = chunk.readUInt32LE(4)
    if (id === 'ds64') {
      const body = readAt(fd, offset + 8, 16)
      if (body.length === 16) ds64DataSize = Number(body.readBigUInt64LE(8))
    } else if (id === 'fmt ') {
      const body = readAt(fd, offset + 8, Math.min(chunkSize, 40))
      if (body.length < 16) return null
      let tag = body.readUInt16LE(0)
      // WAVE_FORMAT_EXTENSIBLE: the real format is the first two bytes of the sub-format GUID.
      if (tag === 0xfffe && body.length >= 26) tag = body.readUInt16LE(24)
      fmt = {
        tag,
        channels: body.readUInt16LE(2),
        sampleRate: body.readUInt32LE(4),
        blockAlign: body.readUInt16LE(12),
        bits: body.readUInt16LE(14),
      }
    } else if (id === 'data') {
      if (!fmt || fmt.channels === 0 || fmt.sampleRate === 0) return null
      if (fmt.tag !== 1 && fmt.tag !== 3) {
        throw new Error(
          `${fmt.tag === 2 ? 'ADPCM' : `format ${fmt.tag}`} WAV is not supported`,
        )
      }
      const dataOffset = offset + 8
      const available = size - dataOffset
      const declared =
        chunkSize === 0xffffffff && ds64DataSize !== null
          ? ds64DataSize
          : chunkSize
      // An unfinished or over-4-GB file: the samples run to the end of the file.
      const dataBytes =
        declared === 0 || declared === 0xffffffff || declared > available
          ? available
          : declared
      const float = fmt.tag === 3
      const bytes = fmt.bits / 8
      if (![1, 2, 3, 4, 8].includes(bytes) || (float && bytes < 4)) {
        throw new Error(`${fmt.bits}-bit WAV is not supported`)
      }
      const frameBytes = fmt.blockAlign || bytes * fmt.channels
      return {
        sampleRate: fmt.sampleRate,
        channels: fmt.channels,
        frames: Math.floor(dataBytes / frameBytes),
        bits: fmt.bits,
        float,
        container: 'wav',
        plainPcm:
          !float &&
          bytes >= 2 &&
          bytes <= 4 &&
          frameBytes === bytes * fmt.channels,
        dataOffset,
        bigEndian: false,
      }
    }
    offset += 8 + chunkSize + (chunkSize % 2)
  }
  return null
}

/** An 80-bit IEEE extended float (AIFF's sample rate). */
function extended80(buf: Buffer, at: number): number {
  const exponent = buf.readUInt16BE(at) & 0x7fff
  const hi = buf.readUInt32BE(at + 2)
  const lo = buf.readUInt32BE(at + 6)
  if (exponent === 0 && hi === 0 && lo === 0) return 0
  return (hi * 2 ** 32 + lo) * 2 ** (exponent - 16383 - 63)
}

function aiffHeader(fd: number, size: number): Header | null {
  const head = readAt(fd, 0, 12)
  if (head.length < 12) return null
  const form = head.toString('ascii', 8, 12)
  if (
    head.toString('ascii', 0, 4) !== 'FORM' ||
    (form !== 'AIFF' && form !== 'AIFC')
  ) {
    return null
  }
  let offset = 12
  let comm: {
    channels: number
    frames: number
    bits: number
    sampleRate: number
    compression: string
  } | null = null
  while (offset + 8 <= size) {
    const chunk = readAt(fd, offset, 8)
    const id = chunk.toString('ascii', 0, 4)
    const chunkSize = chunk.readUInt32BE(4)
    if (id === 'COMM') {
      const body = readAt(fd, offset + 8, Math.min(chunkSize, 26))
      if (body.length < 18) return null
      comm = {
        channels: body.readUInt16BE(0),
        frames: body.readUInt32BE(2),
        bits: body.readUInt16BE(6),
        sampleRate: extended80(body, 8),
        compression:
          form === 'AIFC' && body.length >= 22
            ? body.toString('ascii', 18, 22)
            : 'NONE',
      }
    } else if (id === 'SSND') {
      if (!comm || comm.channels === 0) return null
      const dataStart = readAt(fd, offset + 8, 4).readUInt32BE(0)
      const compression = comm.compression.toLowerCase()
      const float = compression === 'fl32' || compression === 'fl64'
      if (!['none', 'twos', 'sowt', 'fl32', 'fl64'].includes(compression)) {
        throw new Error(`AIFF-C "${comm.compression}" is not supported`)
      }
      const bits = compression === 'fl64' ? 64 : float ? 32 : comm.bits
      if (![8, 16, 24, 32, 64].includes(bits)) {
        throw new Error(`${bits}-bit AIFF is not supported`)
      }
      return {
        sampleRate: Math.round(comm.sampleRate),
        channels: comm.channels,
        frames: comm.frames,
        bits,
        float,
        container: 'aiff',
        plainPcm: false,
        dataOffset: offset + 16 + dataStart,
        bigEndian: compression !== 'sowt',
      }
    }
    offset += 8 + chunkSize + (chunkSize % 2)
  }
  return null
}

/** A WAV's or AIFF's format and where its samples are; null for other files (FFmpeg reads those). */
export function readAudioHeader(file: string): Header | null {
  const fd = openSync(file, 'r')
  try {
    const size = fstatSync(fd).size
    return wavHeader(fd, size) ?? aiffHeader(fd, size)
  } finally {
    closeSync(fd)
  }
}
