import { useState } from 'react'

import { usePermissions } from '~/provider/permissions-provider'

/**
 * Whether another person signed in since the last render (the account menu
 * switches without starting the app again): what the one before left open
 * isn't theirs to see. A connection lost meanwhile is no other person.
 */
export function useIsAnotherUser(): boolean {
  const { userId } = usePermissions()
  const [last, setLast] = useState(userId)
  if (userId === null || userId === last) return false
  setLast(userId)
  return last !== null
}
