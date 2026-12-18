import { z } from 'zod'

import { defineTool } from '../../mcp/defineTool'
import { applySyncProfile } from '../../obs/run/applySyncProfile'

export const obsSyncProfileApplyTool = defineTool({
  name: 'obs_sync_profile_apply',
  description:
    'Put a saved sync profile back in OBS (after a restart, or before its scene goes live). Returns the settings before and after; obs_sync_undo puts them back. ' +
    'Profiles are never applied by themselves when a scene changes: moving the audio offset mid-stream makes the sound jump.',
  input: z.object({ name: z.string().trim().min(1) }),
  permission: 'mixing.control',
  run: ({ name }) => applySyncProfile(name),
})
