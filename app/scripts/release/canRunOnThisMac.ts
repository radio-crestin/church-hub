/**
 * Whether this Mac can run a target's code: natively, or the Intel build on
 * Apple Silicon through Rosetta, which macOS 28 limits to old games. A build
 * it cannot run is still checked statically, never smoke-tested.
 */
import { spawnSync } from 'node:child_process'

import type { MacosTarget } from './macosTargets'

const ARCH_FLAGS: Record<MacosTarget['arch'], string> = {
  arm64: '-arm64',
  x64: '-x86_64',
}

export function canRunOnThisMac(target: MacosTarget): boolean {
  const probe = spawnSync('arch', [ARCH_FLAGS[target.arch], '/usr/bin/true'], {
    timeout: 30_000,
  })
  return probe.status === 0
}
