/** `promise`'s value, or `late` once `ms` pass without one. */
export function settleWithin<T, L>(
  promise: Promise<T>,
  ms: number,
  late: L,
): Promise<T | L> {
  let timer: ReturnType<typeof setTimeout> | undefined
  const deadline = new Promise<L>((resolve) => {
    timer = setTimeout(() => resolve(late), ms)
  })
  return Promise.race([promise, deadline]).finally(() => clearTimeout(timer))
}
