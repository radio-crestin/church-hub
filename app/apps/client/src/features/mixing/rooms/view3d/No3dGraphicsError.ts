/** This computer gives the page no WebGL (no GPU, a blocklisted driver, Remote Desktop, a VM). */
export class No3dGraphicsError extends Error {
  constructor(cause: unknown) {
    super('WebGL is not available', { cause })
    this.name = 'No3dGraphicsError'
  }
}
