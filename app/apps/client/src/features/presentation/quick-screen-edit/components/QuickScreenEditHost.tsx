import { lazy, Suspense } from 'react'

import {
  closeQuickScreenEdit,
  useQuickScreenEditRequest,
} from '../store/quickScreenEdit'

// The editor is loaded when it is first opened, not with the app.
const QuickScreenEditModal = lazy(() => import('./QuickScreenEditModal'))

/** Once in the app: the screen editor a preview's screen list opens. */
export function QuickScreenEditHost() {
  const request = useQuickScreenEditRequest()
  if (!request) return null
  return (
    <Suspense>
      <QuickScreenEditModal request={request} onClose={closeQuickScreenEdit} />
    </Suspense>
  )
}
