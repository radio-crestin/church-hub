import { createContext, useContext } from 'react'

import type { QueueAddEditorsHandle } from './QueueAddEditors'

export const QueueAddingContext = createContext<QueueAddEditorsHandle | null>(
  null,
)

/** The control room's adding and editing, from anything within `QueueAdding`. */
export function useQueueAdding(): QueueAddEditorsHandle {
  const adding = useContext(QueueAddingContext)
  if (!adding) throw new Error('useQueueAdding must be used within QueueAdding')
  return adding
}
