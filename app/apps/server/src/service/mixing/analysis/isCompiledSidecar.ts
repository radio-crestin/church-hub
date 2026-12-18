/** Whether this is the compiled sidecar (its entry is inside the binary), not Bun running the source. */
export const isCompiledSidecar = () =>
  Bun.main.includes('$bunfs') || Bun.main.includes('~BUN')
