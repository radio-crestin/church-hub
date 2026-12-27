import { useQuery } from '@tanstack/react-query'

import { AUTOMATIONS_GATE_KEY } from '../constants'
import { fetchGate } from '../service/fetchGate'

/** What the Automations page holds back, kept fresh by the `automations_changed` ping (no polling). */
export const useAutomationsGate = () =>
  useQuery({ queryKey: AUTOMATIONS_GATE_KEY, queryFn: fetchGate })
