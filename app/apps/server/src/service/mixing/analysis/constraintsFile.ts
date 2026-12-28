import { join } from 'node:path'

import { pythonPackageDir } from './pythonPackageDir'

export const CONSTRAINTS = 'constraints.txt'

/** The versions no install may bring into the agents' Python, as uv's `--constraint` takes them. */
export const constraintsFile = () => join(pythonPackageDir(), CONSTRAINTS)
