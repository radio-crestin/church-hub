import { z } from 'zod'

import { audioArg, camerasArg, sceneArg } from './obsArgs'
import { defineTool } from '../../mcp/defineTool'
import { saveSyncProfile } from '../../obs/run/saveSyncProfile'

export const obsSyncProfileSaveTool = defineTool({
  name: 'obs_sync_profile_save',
  description:
    "Save what OBS has now (the mixer audio's sync offset, the cameras' Render Delay) as a sync profile, to put back later without measuring. " +
    'With scene, the profile is for that scene and holds its cameras. A profile of the same name is replaced.',
  input: z.object({
    name: z.string().trim().min(1).max(60),
    cameras: camerasArg,
    scene: sceneArg,
    audioInput: audioArg,
  }),
  permission: 'mixing.control',
  run: ({ name, ...sources }) => saveSyncProfile(name, sources),
})
