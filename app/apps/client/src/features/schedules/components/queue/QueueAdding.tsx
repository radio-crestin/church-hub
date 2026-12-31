import { type ReactNode, useMemo, useRef } from 'react'

import { useHasPermission } from '~/provider/permissions-provider'
import { QueueAddEditors, type QueueAddEditorsHandle } from './QueueAddEditors'
import { QueueAddingContext } from './QueueAddingContext'
import { useAddItemShortcut } from '../../add-item/hooks/useAddItemShortcut'
import { useQueueTarget } from '../../hooks/useQueueTarget'

/**
 * Adding to the control room's queue, for all of its page: the key opens the
 * add window with the queue's column hidden too, as beside a web page.
 */
export function QueueAdding({ children }: { children: ReactNode }) {
  const canEdit = useHasPermission('programs.edit')
  const target = useQueueTarget()
  const editorsRef = useRef<QueueAddEditorsHandle>(null)
  const adding = useMemo<QueueAddEditorsHandle>(
    () => ({
      open: () => editorsRef.current?.open(),
      edit: (item) => editorsRef.current?.edit(item),
      editNote: (item) => editorsRef.current?.editNote(item),
    }),
    [],
  )
  useAddItemShortcut(adding.open, canEdit)

  return (
    <QueueAddingContext.Provider value={adding}>
      {children}
      {canEdit && target && (
        <QueueAddEditors
          ref={editorsRef}
          scheduleId={target.id}
          title={target.title}
        />
      )}
    </QueueAddingContext.Provider>
  )
}
