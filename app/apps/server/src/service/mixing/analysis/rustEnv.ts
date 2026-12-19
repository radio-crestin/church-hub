import { delimiter } from 'node:path'

import { analysisPaths } from './analysisPaths'

/** The environment cargo and rustc run with: this toolchain's homes, its bin first on PATH. */
export function rustEnv(
  base: NodeJS.ProcessEnv = process.env,
): NodeJS.ProcessEnv {
  const p = analysisPaths().rust
  return {
    ...base,
    RUSTUP_HOME: p.rustupHome,
    CARGO_HOME: p.cargoHome,
    PATH: `${p.bin}${delimiter}${base.PATH ?? base.Path ?? ''}`,
  }
}
