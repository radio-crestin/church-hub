/** Whether this runs as the compiled sidecar (`bun build --compile`), not from source. */
export function isCompiledSidecar(): boolean {
  return Bun.main.includes('$bunfs') || Bun.main.includes('~BUN')
}
