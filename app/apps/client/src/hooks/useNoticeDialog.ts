import { useEffect, useRef } from 'react'

/**
 * The <dialog> of a notice that opens with its component. `onClose` is
 * called once, in the press that closes it: the browser's own close event
 * comes a moment later, too late when the app goes with that press.
 */
export function useNoticeDialog(onClose: () => void) {
  const ref = useRef<HTMLDialogElement>(null)
  const isClosed = useRef(false)

  useEffect(() => ref.current?.showModal(), [])

  const tellClosed = () => {
    if (isClosed.current) return
    isClosed.current = true
    onClose()
  }
  const close = () => {
    tellClosed()
    ref.current?.close()
  }

  return {
    // Escape: the browser says cancel first, or only close.
    dialogProps: { ref, onCancel: tellClosed, onClose: tellClosed },
    close,
  }
}
