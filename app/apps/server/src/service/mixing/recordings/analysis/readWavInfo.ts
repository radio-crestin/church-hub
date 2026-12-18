import { closeSync, existsSync, fstatSync, openSync, readSync } from 'node:fs'

import type { WavInfo } from './types'

const PCM = 1
const FLOAT = 3
const EXTENSIBLE = 0xfffe

type Format = Omit<WavInfo, 'dataOffset' | 'dataBytes' | 'durationMs'>

/** The fmt chunk at `at`; null for anything but integer PCM and float. */
function readFormat(head: Buffer, at: number): Format | null {
  let tag = head.readUInt16LE(at)
  // WAVE_FORMAT_EXTENSIBLE: the real format is the sub-format GUID's first two bytes.
  if (tag === EXTENSIBLE) {
    if (head.length < at + 26) return null
    tag = head.readUInt16LE(at + 24)
  }
  if (tag !== PCM && tag !== FLOAT) return null
  return {
    channels: head.readUInt16LE(at + 2),
    sampleRate: head.readUInt32LE(at + 4),
    bitDepth: head.readUInt16LE(at + 14),
    float: tag === FLOAT,
  }
}

/** `length` bytes of the open file from `position` (fewer at its end). */
function readAt(fd: number, length: number, position: number): Buffer {
  const buf = Buffer.alloc(length)
  return buf.subarray(0, readSync(fd, buf, 0, length, position))
}

/**
 * Reads a WAV's format and where its samples are: RIFF, and RF64 (the audio process's files over 4 GB) through its
 * ds64 sizes. The chunks are walked in the file, so any metadata before the samples (a DAW's bext, iXML or LIST)
 * is skipped whatever its size. An unfinished file's samples run to the end of the file. Null when it is missing or
 * isn't a WAV this reads.
 */
export function readWavInfo(file: string): WavInfo | null {
  if (!existsSync(file)) return null
  const fd = openSync(file, 'r')
  try {
    const size = fstatSync(fd).size
    const head = readAt(fd, 12, 0)
    const riff = head.toString('ascii', 0, 4)
    if (
      head.length < 12 ||
      (riff !== 'RIFF' && riff !== 'RF64') ||
      head.toString('ascii', 8, 12) !== 'WAVE'
    ) {
      return null
    }
    let offset = 12
    let format: Format | null = null
    let ds64Data: number | null = null
    while (offset + 8 <= size) {
      const chunk = readAt(fd, 8, offset)
      const id = chunk.toString('ascii', 0, 4)
      const chunkSize = chunk.readUInt32LE(4)
      if (id === 'ds64') {
        const body = readAt(fd, 16, offset + 8)
        if (body.length === 16) ds64Data = Number(body.readBigUInt64LE(8))
      } else if (id === 'fmt ') {
        const body = readAt(fd, Math.min(chunkSize, 40), offset + 8)
        format = body.length >= 16 ? readFormat(body, 0) : null
      } else if (id === 'data') {
        if (!format || format.channels === 0) return null
        const dataOffset = offset + 8
        const available = size - dataOffset
        const declared =
          chunkSize === 0xffffffff && ds64Data !== null ? ds64Data : chunkSize
        const dataBytes =
          declared === 0 || declared === 0xffffffff || declared > available
            ? available
            : declared
        const bytesPerSecond =
          format.sampleRate * format.channels * (format.bitDepth / 8)
        return {
          ...format,
          dataOffset,
          dataBytes,
          durationMs: Math.round((dataBytes / bytesPerSecond) * 1000),
        }
      }
      offset += 8 + chunkSize + (chunkSize % 2)
    }
    return null
  } finally {
    closeSync(fd)
  }
}
