import { useEffect, useRef } from 'react'

/**
 * While `isOpen`, Escape closes the menu or popover, and only it. The press
 * is taken in the capture phase and stopped there, so the page's own Escape
 * (hiding the projection, going back to the list) and a dialog around the
 * popover never see it. A press that is not `isMine` goes on to them.
 */
export function useCloseOnEscape(
  isOpen: boolean,
  onClose: () => void,
  isMine: () => boolean = () => true,
) {
  const onCloseRef = useRef(onClose)
  onCloseRef.current = onClose
  const isMineRef = useRef(isMine)
  isMineRef.current = isMine

  useEffect(() => {
    if (!isOpen) return
    const closeOnEscape = (event: KeyboardEvent) => {
      if (event.key !== 'Escape' || !isMineRef.current()) return
      event.preventDefault()
      event.stopPropagation()
      onCloseRef.current()
    }
    window.addEventListener('keydown', closeOnEscape, true)
    return () => window.removeEventListener('keydown', closeOnEscape, true)
  }, [isOpen])
}
