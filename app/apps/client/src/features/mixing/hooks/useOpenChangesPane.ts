import { useMixingPanesHere } from './useMixingPanes'

/** Opens the Changes pane, where a comparison picked in the browser shows; a page without the panes shows it itself. */
export function useOpenChangesPane() {
  const panes = useMixingPanesHere()
  return () => panes?.toggle('changes', true)
}
