import { WebGLRenderer } from 'three'

import { No3dGraphicsError } from './No3dGraphicsError'

/** A WebGL renderer, or No3dGraphicsError when the computer has no WebGL to give. */
export function createRenderer(): WebGLRenderer {
  try {
    return new WebGLRenderer({ antialias: true })
  } catch (error) {
    throw new No3dGraphicsError(error)
  }
}
