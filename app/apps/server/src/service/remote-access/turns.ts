/** Lets `most` go on at once; the others wait, first come, first served. */
export function createTurns(most: number) {
  const waiting: Array<() => void> = []
  let busy = 0
  return {
    begin: async () => {
      if (busy < most) busy++
      else await new Promise<void>((resolve) => waiting.push(resolve))
    },
    /** One is done: its place goes to the next. */
    end: () => {
      const next = waiting.shift()
      if (next) next()
      else busy--
    },
  }
}
