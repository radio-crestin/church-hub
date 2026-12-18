/** Changes in time order (stable: changes at the same moment keep their order). */
export function byTime<T extends { t: number }>(changes: T[]): T[] {
  return [...changes].sort((a, b) => a.t - b.t)
}
