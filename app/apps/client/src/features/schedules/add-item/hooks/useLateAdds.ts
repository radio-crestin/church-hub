import { useCallback, useState } from 'react'

import { onServerChange } from '~/features/app-runtime/service/serverChange'
import { createLogger } from '~/utils/logger'
import type { AddToScheduleInput } from '../../types'

const logger = createLogger('schedules:add-item')

/** Adds it and says how it went; over once it is saved, or could not be. */
export type AddFound = (
  input: AddToScheduleInput,
  name: string,
) => Promise<void>

interface Found {
  input: AddToScheduleInput
  name: string
}

/** Something to add that is still looked for. */
export interface LateAdd {
  id: number
  typed: string
  /** How many arrows down from the first result. */
  steps: number
  /** It is found; or there is nothing to add for it. */
  settle: (found: Found | null) => void
}

let lastId = 0
let turn: Promise<void> = Promise.resolve()
onServerChange({ settled: () => turn })

/**
 * Runs it once all that was asked for before it is saved: two at once could
 * go in the wrong way round. Not the page's: leaving it stops nothing.
 */
function inTurn(add: () => Promise<void>) {
  turn = turn
    .then(add)
    .catch((error) => logger.error('Adding an item failed', error))
}

/**
 * Adding while the add window goes on to the next thing: each item goes where
 * its window said, all in the order they were asked for, also one taken with
 * Enter while it was still looked for (`lookingFor`, for a LateAddFinder).
 */
export function useLateAdds(onAdd: AddFound) {
  const [lookingFor, setLookingFor] = useState<LateAdd[]>([])

  const add = useCallback(
    (input: AddToScheduleInput, name: string) =>
      inTurn(() => onAdd(input, name)),
    [onAdd],
  )

  const addLater = useCallback(
    (typed: string, steps: number) => {
      lastId += 1
      const id = lastId
      const search = new Promise<Found | null>((resolve) => {
        const settle = (found: Found | null) => {
          resolve(found)
          setLookingFor((all) => all.filter((late) => late.id !== id))
        }
        setLookingFor((all) => [...all, { id, typed, steps, settle }])
      })
      inTurn(async () => {
        const found = await search
        if (found) await onAdd(found.input, found.name)
      })
    },
    [onAdd],
  )

  return { lookingFor, add, addLater }
}
