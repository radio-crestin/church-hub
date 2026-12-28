import { useEffect } from 'react'

import { goesOnWithoutText, holdUnsaved } from '../service/unsavedText'

/**
 * While `isUnsaved`, an editor holds changes: closing the app or leaving the
 * account asks first, and starting over on another server waits (startOver).
 */
export function useHoldUnsaved(isUnsaved: boolean): void {
  useEffect(() => {
    if (!isUnsaved) return
    const release = holdUnsaved()
    const ask = (event: BeforeUnloadEvent) => {
      if (goesOnWithoutText()) return
      event.preventDefault()
      // Chrome shows its question only with a value set.
      event.returnValue = ''
    }
    window.addEventListener('beforeunload', ask)
    return () => {
      release()
      window.removeEventListener('beforeunload', ask)
    }
  }, [isUnsaved])
}
