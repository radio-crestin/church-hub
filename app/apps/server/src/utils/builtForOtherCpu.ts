import { nativeArchs } from './nativeArch'

const CPU = process.arch === 'arm64' ? 'aarch64' : 'x86_64'

/**
 * Whether a program is built for another CPU than this server's. On an Apple
 * silicon Mac an Intel one still starts, through Rosetta, but only until
 * macOS 28 (Apple's support article 102527): what the Intel version of the
 * app once downloaded is fetched again, never kept. A script is for any CPU.
 */
export function builtForOtherCpu(file: string): boolean {
  const archs = nativeArchs(file)
  return !!archs && !archs.includes(CPU)
}
