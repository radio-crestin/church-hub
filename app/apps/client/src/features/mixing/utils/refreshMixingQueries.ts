import type { QueryClient } from '@tanstack/react-query'

import { refreshDiffs } from './refreshDiffs'
import { AGENT_AREAS, type AgentArea, agentQueryKey } from '../agents/constants'
import {
  FOLLOW_STATUS_QUERY_KEY,
  LISTEN_QUERY_KEY,
  MIX_CHANGES_QUERY_KEY,
  MIX_DIFF_QUERY_KEY,
  MIX_LAYERS_QUERY_KEY,
  MIX_LOCATORS_QUERY_KEY,
  MIX_PARAMS_QUERY_KEY,
  MIX_SCENES_QUERY_KEY,
  MIX_STATE_QUERY_KEY,
  MIXERS_QUERY_KEY,
  MIXING_QUERY_KEY,
  MONITOR_QUERY_KEY,
  RECORDING_WAVEFORM_QUERY_KEY,
  SAVED_CONSOLES_QUERY_KEY,
  SOLO_LOOP_QUERY_KEY,
} from '../constants'
import { HOSTFX_QUERY_KEY, hostFxKey } from '../hostfx/constants'
import { TERMINALS_QUERY_KEY } from '../terminals/constants'

/** The `mixing_changed` ping's payload: what changed, and for `params` which blocks. */
export interface MixingChanged {
  what: string
  targets?: string[]
}

/**
 * Re-reads only what a `mixing_changed` ping says changed: a moved fader
 * re-reads the strips, a changed EQ only that block's parameters. Anything
 * else (the connection) re-reads the whole Mixing page.
 */
export function refreshMixingQueries(
  queryClient: QueryClient,
  { what, targets }: MixingChanged,
) {
  const refresh = (queryKey: readonly unknown[]) =>
    void queryClient.invalidateQueries({ queryKey })
  switch (what) {
    case 'strips':
      refresh(MIX_STATE_QUERY_KEY)
      refresh(MIX_PARAMS_QUERY_KEY)
      refresh(SOLO_LOOP_QUERY_KEY)
      return
    case 'params':
      // A loop channel's sends are its parameters: the loop's safety reads them.
      refresh(SOLO_LOOP_QUERY_KEY)
      // A USB send moved: Monitor audio's mixes and routings (lost or not).
      refresh(MONITOR_QUERY_KEY)
      if (!targets) return refresh(MIX_PARAMS_QUERY_KEY)
      for (const target of targets) {
        refresh([...MIX_PARAMS_QUERY_KEY, target])
        // A channel's Detail pane lists its sends and its preamp too.
        const [kind, channel] = target.split(':')
        if (kind === 'send')
          refresh([...MIX_PARAMS_QUERY_KEY, `channel:${channel}`])
        if (kind === 'headamp') refresh(MIX_PARAMS_QUERY_KEY)
      }
      return
    case 'changes':
      refresh(MIX_CHANGES_QUERY_KEY)
      // A mixer's "edited" count.
      refresh(MIXERS_QUERY_KEY)
      refresh(MONITOR_QUERY_KEY)
      refreshDiffs(queryClient)
      // A change to the console may have taken a Host FX slot's routing (its banner shows it).
      refresh(hostFxKey('routing'))
      // An undo on the virtual mixer may have put the broadcast mix back.
      refresh(agentQueryKey('broadcast'))
      return
    case 'hostfx':
      return refresh(HOSTFX_QUERY_KEY)
    case 'scenes':
      refresh(MIX_SCENES_QUERY_KEY)
      refresh(MIX_DIFF_QUERY_KEY)
      // A scene load can take a monitor routing away.
      refresh(MONITOR_QUERY_KEY)
      return
    case 'mixers':
      return refresh(MIXERS_QUERY_KEY)
    case 'locators':
      return refresh(MIX_LOCATORS_QUERY_KEY)
    case 'listen':
      return refresh(LISTEN_QUERY_KEY)
    case 'monitor':
      return refresh(MONITOR_QUERY_KEY)
    case 'mixes':
      refresh(MIX_LAYERS_QUERY_KEY)
      refresh(FOLLOW_STATUS_QUERY_KEY)
      return
    case 'consoles':
      // Each saved console keeps its own room: the active room may change with it.
      refresh(SAVED_CONSOLES_QUERY_KEY)
      refresh(MIXERS_QUERY_KEY)
      refresh(agentQueryKey('rooms'))
      refresh(SOLO_LOOP_QUERY_KEY)
      refresh(MONITOR_QUERY_KEY)
      return
    case 'terminals':
      return refresh(TERMINALS_QUERY_KEY)
    case 'pages':
      // The list, and only the open pages that changed.
      refresh(agentQueryKey('pages', 'page_list'))
      for (const id of targets ?? [])
        refresh(agentQueryKey('pages', 'page', id))
      return
    case 'playback':
      return refresh(agentQueryKey('recordings', 'playback_status'))
    case 'waveform':
      for (const id of targets ?? [])
        refresh([...RECORDING_WAVEFORM_QUERY_KEY, id])
      return
    default:
      // An area's own ping re-reads only that area; anything else (the
      // connection) the whole page.
      refresh(
        AGENT_AREAS.includes(what as AgentArea)
          ? agentQueryKey(what as AgentArea)
          : MIXING_QUERY_KEY,
      )
  }
}
