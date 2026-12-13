/** `work`'s result, or `fallback` once `ms` pass first (the work goes on). */
export function settleWithin<T>(
  work: Promise<T>,
  ms: number,
  fallback: T,
): Promise<T> {
  return Promise.race([
    work,
    new Promise<T>((resolve) => setTimeout(() => resolve(fallback), ms)),
  ])
}
