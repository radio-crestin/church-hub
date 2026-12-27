import { goesOnWithoutText } from '~/features/app-runtime/service/unsavedText'
import { leftPages } from './leftPages'

/**
 * Closing the app asks first while a hidden page has changes not saved (its
 * editor asks for itself only while it shows). Returns what stops it.
 */
export function askBeforeClosing(): () => void {
  const ask = (event: BeforeUnloadEvent) => {
    const hasUnsaved = [...leftPages].some((page) => page.hasUnsavedEditor)
    if (!hasUnsaved || goesOnWithoutText()) return
    event.preventDefault()
    // Chrome shows its question only with a value set.
    event.returnValue = ''
  }
  window.addEventListener('beforeunload', ask)
  return () => window.removeEventListener('beforeunload', ask)
}
