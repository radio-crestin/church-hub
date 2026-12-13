import type { RouterHistory } from '@tanstack/react-router'

import { demoIndexOf } from '../utils/demoIndex'

/**
 * The phone demo's pages in the page's own history too. Its router keeps
 * them in memory (demoRoute), so the phone's Back would leave the demo at
 * once: each page it opens adds an entry at the same address, the phone's
 * Back returns to the page before, and only from the demo's first page
 * leaves it, for the first screen.
 */
export function keepDemoInPageHistory(memory: RouterHistory): void {
  // A reload keeps its entry: the demo starts again from there.
  const offset = demoIndexOf(window.history.state) ?? 0
  window.history.replaceState(
    { ...window.history.state, demoIndex: offset },
    '',
  )
  const memoryIndex = () => memory.location.state.__TSR_index
  let followingPhone = false
  let poppedByDemo = false

  memory.subscribe(({ action }) => {
    if (followingPhone) return
    const index = offset + memoryIndex()
    if (action.type === 'PUSH') {
      window.history.pushState({ demoIndex: index }, '')
    } else if (action.type !== 'REPLACE') {
      // The app's own Back or Forward: the page's history follows.
      poppedByDemo = true
      window.history.go(index - (demoIndexOf(window.history.state) ?? offset))
    }
  })

  window.addEventListener('popstate', (event) => {
    if (poppedByDemo) {
      poppedByDemo = false
      return
    }
    const target = demoIndexOf(event.state)
    if (target === undefined) return
    followingPhone = true
    memory.go(target - offset - memoryIndex())
    followingPhone = false
  })
}
