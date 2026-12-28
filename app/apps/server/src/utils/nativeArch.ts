import { closeSync, openSync, readSync, statSync } from 'node:fs'

/** CPU names as Rust target triples start, by each format's machine code. */
const MACH_O_CPUS: Record<number, string> = {
  0x01000007: 'x86_64',
  0x0100000c: 'aarch64',
  7: 'i686',
  12: 'arm',
}
const ELF_MACHINES: Record<number, string> = {
  0x3e: 'x86_64',
  0xb7: 'aarch64',
  0x03: 'i686',
  0x28: 'arm',
}
const PE_MACHINES: Record<number, string> = {
  0x8664: 'x86_64',
  0xaa64: 'aarch64',
  0x14c: 'i686',
}
/** More architectures than this in a "fat" header: a Java class file. */
const MAX_FAT_ARCHS = 8

function head(file: string, length: number): Buffer {
  const fd = openSync(file, 'r')
  try {
    const buffer = Buffer.alloc(length)
    return buffer.subarray(0, readSync(fd, buffer, 0, length, 0))
  } finally {
    closeSync(fd)
  }
}

function cpuName(names: Record<number, string>, code: number): string {
  return names[code] ?? `unknown(0x${code.toString(16)})`
}

function machOArchs(bytes: Buffer): string[] | null {
  const magic = bytes.readUInt32LE(0)
  if (magic === 0xfeedfacf || magic === 0xfeedface)
    return [cpuName(MACH_O_CPUS, bytes.readUInt32LE(4))]
  const fatMagic = bytes.readUInt32BE(0)
  if (fatMagic !== 0xcafebabe && fatMagic !== 0xcafebabf) return null
  const count = bytes.readUInt32BE(4)
  if (count === 0 || count > MAX_FAT_ARCHS) return null
  const entrySize = fatMagic === 0xcafebabf ? 32 : 20
  return Array.from({ length: count }, (_, index) =>
    cpuName(MACH_O_CPUS, bytes.readUInt32BE(8 + index * entrySize)),
  )
}

/** Where a real PE header starts at most; any "MZ" file may claim more. */
const MAX_PE_OFFSET = 64 * 1024

function peArch(file: string, bytes: Buffer): string[] | null {
  const peOffset = bytes.readUInt32LE(0x3c)
  if (peOffset > MAX_PE_OFFSET || peOffset + 6 > statSync(file).size)
    return null
  const header = head(file, peOffset + 6)
  if (header.toString('latin1', peOffset, peOffset + 4) !== 'PE\0\0')
    return null
  return [cpuName(PE_MACHINES, header.readUInt16LE(peOffset + 4))]
}

/**
 * The CPU architectures a native executable or library is built for (Mach-O,
 * universal Mach-O, ELF or PE), or null when the file is not one.
 */
export function nativeArchs(file: string): string[] | null {
  const bytes = head(file, 8 + MAX_FAT_ARCHS * 32)
  if (bytes.length < 0x40) return null
  const machO = machOArchs(bytes)
  if (machO) return machO
  if (bytes.toString('latin1', 0, 4) === '\x7fELF')
    return [cpuName(ELF_MACHINES, bytes.readUInt16LE(18))]
  if (bytes.toString('latin1', 0, 2) === 'MZ') return peArch(file, bytes)
  return null
}
