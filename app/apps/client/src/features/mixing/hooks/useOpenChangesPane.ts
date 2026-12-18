import { useMixingPanes } from './useMixingPanes'

/** Opens the Changes pane, where a comparison picked elsewhere (the browser, Setup) shows. */
export function useOpenChangesPane() {
  const { toggle } = useMixingPanes()
  return () => toggle('changes', true)
}
