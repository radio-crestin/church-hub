/** What failed waits longer after each failure before it is tried again. */
export class Attempts {
  private readonly failed = new Map<string, { times: number; retryAt: number }>()

  constructor(
    private readonly firstWaitMs: number,
    private readonly longestWaitMs: number
  ) {}

  /** Whether it failed too recently to be tried again. */
  isWaiting(what: string): boolean {
    return Date.now() < (this.failed.get(what)?.retryAt ?? 0)
  }

  /** Runs `work`, unless it failed too recently. */
  async try(what: string, work: () => Promise<void>): Promise<void> {
    if (this.isWaiting(what)) throw new Error(`${what} failed before, and waits to be tried again`)
    try {
      await work()
      this.failed.delete(what)
    } catch (error) {
      const times = (this.failed.get(what)?.times ?? 0) + 1
      const waitMs = Math.min(this.firstWaitMs * 2 ** (times - 1), this.longestWaitMs)
      this.failed.set(what, { times, retryAt: Date.now() + waitMs })
      throw error
    }
  }
}
