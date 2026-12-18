import { Buffer, isUtf8 } from 'node:buffer'

/** UTF-16 text, or null when the bytes are not (odd length, broken surrogates, NUL characters). */
function utf16(data: Uint8Array): string | null {
  const bigEndian = data[0] === 0xfe && data[1] === 0xff
  const littleEndian = data[0] === 0xff && data[1] === 0xfe
  const body = bigEndian || littleEndian ? data.subarray(2) : data
  if (body.length % 2 !== 0) return null
  const bytes = Buffer.from(body)
  if (bigEndian) bytes.swap16()
  const text = new TextDecoder('utf-16le').decode(bytes)
  return text.includes('�') || text.includes('\0') ? null : text
}

/** A file's text in the first encoding that fits: UTF-8 (BOM allowed), UTF-16 (BOM or little-endian), Latin-1. */
export function decodeText(data: Uint8Array): string {
  const hasBom = data[0] === 0xef && data[1] === 0xbb && data[2] === 0xbf
  const utf8 = hasBom ? data.subarray(3) : data
  if (isUtf8(utf8)) return new TextDecoder().decode(utf8)
  return utf16(data) ?? Buffer.from(data).toString('latin1')
}
