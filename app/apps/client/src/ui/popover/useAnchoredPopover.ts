import { useEffect, useRef, useState } from 'react'

import { useCloseOnEscape } from '~/hooks/useCloseOnEscape'

/**
 * A popover opened from a button: where the button was when it opened (to
 * place the panel from), and the refs to put on both. A press outside them,
 * or Escape, closes it.
 */
export function useAnchoredPopover() {
  const [anchor, setAnchor] = useState<DOMRect | null>(null)
  const buttonRef = useRef<HTMLButtonElement>(null)
  const panelRef = useRef<HTMLDivElement>(null)

  useEffect(() => {
    if (!anchor) return
    const close = (event: Event) => {
      const target = event.target as Node
      if (
        panelRef.current?.contains(target) ||
        buttonRef.current?.contains(target)
      )
        return
      setAnchor(null)
    }
    document.addEventListener('pointerdown', close)
    return () => document.removeEventListener('pointerdown', close)
  }, [anchor])
  useCloseOnEscape(!!anchor, () => setAnchor(null))

  const toggle = () =>
    setAnchor((open) =>
      open ? null : (buttonRef.current?.getBoundingClientRect() ?? null),
    )

  return { anchor, toggle, buttonRef, panelRef }
}
