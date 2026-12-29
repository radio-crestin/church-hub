import { useCallback, useEffect, useRef, useState } from 'react'

import type { AddToScheduleInput } from '../../types'

/** Adds it and says how it went; over once it is saved, or could not be. */
export type AddFound = (
  input: AddToScheduleInput,
  name: string,
) => Promise<void>

/** Something to add, in its turn: found already, or still looked for. */
export interface LateAdd {
  id: number
  typed: string
  /** How many arrows down from the first result. */
  steps: number
  /** Adds it where its window said, whatever has started since. */
  addTo: AddFound
  found?: { input: AddToScheduleInput; name: string }
}

let lastId = 0

/**
 * What was asked for with Enter while it was still looked for, once the
 * window went on to the next thing: each is added as soon as it is found, and
 * all in the order they were asked for.
 */
export function useLateAdds(onAdd: AddFound) {
  const [waiting, setWaiting] = useState<LateAdd[]>([])

  // One at a time: two saved at once could go in the wrong way round.
  const first = waiting[0]
  const beingAdded = useRef<number | null>(null)
  useEffect(() => {
    if (!first?.found || beingAdded.current === first.id) return
    beingAdded.current = first.id
    void first
      .addTo(first.found.input, first.found.name)
      .finally(() =>
        setWaiting((all) => all.filter(({ id }) => id !== first.id)),
      )
  }, [first])

  const enqueue = useCallback((entry: Omit<LateAdd, 'id'>) => {
    lastId += 1
    const id = lastId
    setWaiting((all) => [...all, { ...entry, id }])
  }, [])

  return {
    waiting,
    /** Adds what is found, behind what still waits. */
    add: useCallback(
      (input: AddToScheduleInput, name: string) =>
        enqueue({
          typed: name,
          steps: 0,
          addTo: onAdd,
          found: { input, name },
        }),
      [enqueue, onAdd],
    ),
    addLater: useCallback(
      (typed: string, steps: number) => enqueue({ typed, steps, addTo: onAdd }),
      [enqueue, onAdd],
    ),
    /** It is found; or there is nothing to add for it. */
    settle: useCallback(
      (id: number, found: LateAdd['found'] | null) =>
        setWaiting((all) =>
          found
            ? all.map((late) => (late.id === id ? { ...late, found } : late))
            : all.filter((late) => late.id !== id),
        ),
      [],
    ),
  }
}
