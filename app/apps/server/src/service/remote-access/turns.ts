/** Lets `most` go on at once; the others wait, first come, first served. */
export function createTurns(most: number) {
  const waiting: Array<() => void> = []
  let busy = 0
  const next = () => {
    const first = waiting.shift()
    if (first) first()
    else busy--
  }
  return {
    /** Resolves when its turn comes, with what ends it: its place goes to the next. */
    begin: async (): Promise<() => void> => {
      if (busy < most) busy++
      else await new Promise<void>((resolve) => waiting.push(resolve))
      let isOver = false
      return () => {
        if (!isOver) next()
        isOver = true
      }
    },
  }
}
