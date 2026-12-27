import { goesOnWithoutText } from '~/features/app-runtime/service/unsavedText'
import { holdsText } from './holdsText'
import { leftPages } from './leftPages'

/**
 * Closing the app asks first while a hidden page holds text not saved (an
 * editor asks for itself only while it shows). Returns what stops it.
 */
export function askBeforeClosing(): () => void {
  const ask = (event: BeforeUnloadEvent) => {
    if (![...leftPages].some(holdsText) || goesOnWithoutText()) return
    event.preventDefault()
    // Chrome shows its question only with a value set.
    event.returnValue = ''
  }
  window.addEventListener('beforeunload', ask)
  return () => window.removeEventListener('beforeunload', ask)
}
