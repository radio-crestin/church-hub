/** The Rust target triples Tauri names external binaries after, by OS and CPU. */
const TRIPLES: Record<string, Record<string, string>> = {
  darwin: { arm64: 'aarch64-apple-darwin', x64: 'x86_64-apple-darwin' },
  linux: {
    arm64: 'aarch64-unknown-linux-gnu',
    x64: 'x86_64-unknown-linux-gnu',
  },
  win32: { x64: 'x86_64-pc-windows-msvc' },
}

/** This machine's target triple (the one a native build bundles for). */
export function hostTargetTriple(): string {
  const triple = TRIPLES[process.platform]?.[process.arch]
  if (!triple) {
    throw new Error(`No FFmpeg for ${process.platform}/${process.arch}`)
  }
  return triple
}
