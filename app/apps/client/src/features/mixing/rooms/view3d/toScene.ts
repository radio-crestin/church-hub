import { Vector3 } from 'three'

import type { Vec3 } from '../types'

/** A room point in three.js space: room x stays x, height (z) goes up (y), depth (y) comes toward the viewer (z). */
export const toScene = (p: Vec3) => new Vector3(p.x, p.z, p.y)
