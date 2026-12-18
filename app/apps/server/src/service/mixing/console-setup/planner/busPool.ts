/**
 * The console's buses as the planner hands them out. `reserved` are never a
 * monitor mix or a subgroup (the X32's FX buses); `named` (the user's) go only
 * to a performer who asks for that bus.
 */
export class BusPool {
  private used = new Set<number>()

  constructor(
    private readonly count: number,
    private readonly reserved: number[],
    private readonly named: number[] = [],
  ) {
    for (const b of reserved) this.used.add(b)
  }

  take(bus: number): boolean {
    if (bus < 1 || bus > this.count || this.used.has(bus)) return false
    this.used.add(bus)
    return true
  }

  free(stereo: boolean, from = 1): number | undefined {
    const busy = (b: number) => this.used.has(b) || this.named.includes(b)
    for (let b = from; b <= this.count; b++) {
      if (stereo && (b % 2 === 0 || busy(b + 1) || b + 1 > this.count)) continue
      if (busy(b)) continue
      this.used.add(b)
      if (stereo) this.used.add(b + 1)
      return b
    }
    return undefined
  }

  freeCount(): number {
    return this.count - new Set([...this.used, ...this.named]).size
  }

  /** The first odd bus after every bus taken so far: a subgroup must not share a send pair with a monitor. */
  nextPairStart(): number {
    const highest = Math.max(
      0,
      ...[...this.used].filter((b) => !this.reserved.includes(b)),
    )
    return highest % 2 === 0 ? highest + 1 : highest + 2
  }
}
