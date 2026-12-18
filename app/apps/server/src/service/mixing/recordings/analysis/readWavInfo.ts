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
  if (tag === EXTENSIBLE) tag = head.readUInt16LE(at + 24)
  if (tag !== PCM && tag !== FLOAT) return null
  return {
    channels: head.readUInt16LE(at + 2),
    sampleRate: head.readUInt32LE(at + 4),
    bitDepth: head.readUInt16LE(at + 14),
    float: tag === FLOAT,
  }
}

/**
 * Reads a WAV's format and where its samples are: RIFF, and RF64 (the audio process's files over 4 GB) through its
 * ds64 sizes. An unfinished file's samples run to the end of the file. Null when it is missing or isn't a WAV this reads.
 */
export function readWavInfo(file: string): WavInfo | null {
  if (!existsSync(file)) return null
  const fd = openSync(file, 'r')
  try {
    const size = fstatSync(fd).size
    const head = Buffer.alloc(Math.min(size, 8192))
    readSync(fd, head, 0, head.length, 0)
    const riff = head.toString('ascii', 0, 4)
    if (
      (riff !== 'RIFF' && riff !== 'RF64') ||
      head.toString('ascii', 8, 12) !== 'WAVE'
    ) {
      return null
    }
    let offset = 12
    let format: Format | null = null
    let ds64Data: number | null = null
    while (offset + 8 <= head.length) {
      const id = head.toString('ascii', offset, offset + 4)
      const chunkSize = head.readUInt32LE(offset + 4)
      if (id === 'ds64' && offset + 24 <= head.length) {
        ds64Data = Number(head.readBigUInt64LE(offset + 16))
      } else if (id === 'fmt ') {
        format = readFormat(head, offset + 8)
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
