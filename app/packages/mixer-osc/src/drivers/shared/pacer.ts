// SPDX-License-Identifier: MIT
// Copyright (c) 2026 Iosif Nicolae. See LICENSE-MIT.

/** How long one piece of a long work may hold the thread everything shares. */
const PIECE_MS = 8

/** For a long loop: awaited at each step, it lets everything else run whenever a piece's time is up. */
export function pacer(): () => Promise<void> {
  let from = performance.now()
  return async () => {
    if (performance.now() - from < PIECE_MS) return
    await new Promise((resolve) => setImmediate(resolve))
    from = performance.now()
  }
}
