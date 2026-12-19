import { useMixingTool } from '../../agents/hooks/useMixingTool'
import type { CaptureSetup } from '../capture/types'

/** The saved measurement-mic setups (capture_list_setups). */
export function useCaptureSetups() {
  return useMixingTool<CaptureSetup[]>('rooms', 'capture_list_setups')
}
