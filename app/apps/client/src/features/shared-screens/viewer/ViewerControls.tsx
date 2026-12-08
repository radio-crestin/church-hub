import { type ReactNode, useEffect, useState } from 'react'

/** The controls show this long after the last touch or mouse move. */
const SHOWN_MS = 3000

/**
 * The viewer's controls, top right: out of sight until the viewer touches
 * the screen or moves the mouse, then gone again a few seconds later.
 * Keyboard focus shows them too.
 */
export function ViewerControls({ children }: { children: ReactNode }) {
  const [shown, setShown] = useState(false)

  useEffect(() => {
    let timer: ReturnType<typeof setTimeout> | undefined
    const show = () => {
      setShown(true)
      clearTimeout(timer)
      timer = setTimeout(() => setShown(false), SHOWN_MS)
    }
    window.addEventListener('pointermove', show)
    window.addEventListener('pointerdown', show)
    return () => {
      clearTimeout(timer)
      window.removeEventListener('pointermove', show)
      window.removeEventListener('pointerdown', show)
    }
  }, [])

  return (
    <div
      data-testid="shared-screen-controls"
      data-shown={shown}
      className={`fixed right-0 top-0 z-10 m-3 mr-[max(0.75rem,env(safe-area-inset-right))] mt-[max(0.75rem,env(safe-area-inset-top))] flex items-center gap-1 rounded-[10px] border border-line bg-panel p-1 shadow-popover focus-within:opacity-100 focus-within:pointer-events-auto ${
        shown ? '' : 'pointer-events-none opacity-0'
      }`}
    >
      {children}
    </div>
  )
}
