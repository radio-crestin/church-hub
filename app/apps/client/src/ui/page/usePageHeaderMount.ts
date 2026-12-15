import { useLayoutEffect } from 'react'

import type { PageShell } from './PageShellContext'

/** Tells the page's shell, before the first paint, that a header is drawn. */
export function usePageHeaderMount(shell: PageShell | null) {
  const onHeaderMount = shell?.onHeaderMount
  useLayoutEffect(() => onHeaderMount?.(), [onHeaderMount])
}
