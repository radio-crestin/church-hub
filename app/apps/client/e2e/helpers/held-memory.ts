import { dlopen, FFIType, ptr } from 'bun:ffi'

/** libproc.h's proc_pid_rusage, and where rusage_info_v0 has ri_phys_footprint. */
const RUSAGE_INFO_V0 = 0
const RUSAGE_INFO_V0_BYTES = 96
const PHYS_FOOTPRINT_AT = 72

function openFootprint(): () => number {
  const { symbols } = dlopen('/usr/lib/libSystem.B.dylib', {
    proc_pid_rusage: {
      args: [FFIType.i32, FFIType.i32, FFIType.ptr],
      returns: FFIType.i32,
    },
  })
  const usage = new BigUint64Array(RUSAGE_INFO_V0_BYTES / 8)
  return () => {
    const failed = symbols.proc_pid_rusage(
      process.pid,
      RUSAGE_INFO_V0,
      ptr(usage),
    )
    const bytes = Number(usage[PHYS_FOOTPRINT_AT / 8])
    if (failed || !bytes)
      throw new Error(`macOS did not give this process's footprint (${failed})`)
    return bytes
  }
}

let footprint: (() => number) | null = null

/**
 * The memory this process holds, in MB. On a Mac its footprint, as Activity
 * Monitor shows it: its resident memory there also counts what it has freed
 * and macOS has not taken back yet, hundreds of MB that come and go. Asked of
 * macOS, as Bun's own rss() is the one or the other by its version (resident
 * in 1.4.2, the footprint in 1.4.3). Throws when macOS doesn't say.
 */
export function heldMemoryMb(): number {
  // rss() alone: memoryUsage() also walks the heap, which costs CPU itself.
  if (process.platform !== 'darwin') return process.memoryUsage.rss() / 1048576
  footprint ??= openFootprint()
  return footprint() / 1048576
}
