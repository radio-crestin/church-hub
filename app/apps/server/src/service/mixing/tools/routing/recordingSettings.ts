import { z } from 'zod'

import { recordSourceArg } from './schemas'
import { currentSession } from '../../console/consoleConnection'
import { defineTool } from '../../mcp/defineTool'
import { requirePermission } from '../../mcp/requirePermission'
import { emitMixingEvent } from '../../mixingEvents'
import {
  getBackupAudio,
  setBackupAudio,
} from '../../recordings/backup/backupAudioSetting'
import { currentConsole } from '../../recordings/currentConsole'
import { recordingCard } from '../../recordings/recorder/recordingCard'
import { getUsbRouting } from '../../routing/getUsbRouting'
import { decideRecordingRouting } from '../../routing/recording/decideRecordingRouting'
import { deleteRecordingPrefs } from '../../routing/recording/deleteRecordingPrefs'
import { checkDeviceId } from '../console/checkDeviceId'
import { deviceIdArg } from '../console/schemas'

export const recordingSettingsTool = defineTool({
  name: 'recording_settings',
  description:
    "The remembered choice about the console's USB sends for recording (X Air): which suggested changes the user approved (each with what the send carried before and after, and the input patch it was approved on: it is made again only while both are as they were) or skipped, and the current suggestions with why. " +
    'With approve / decline (suggestion ids from the current plan) it changes the choice; with forget it drops it, so the next recording asks again. ' +
    "With audioInBackups it chooses whether local backups also copy the recordings' audio (notes and analyses are always backed up). " +
    'Nothing on the console changes here. Returns `audioInBackups` and, with a console connected, the routing report (usb_routing_get) with the choice in `recording.prefs`, and `audioDevice`: the sound card the next recording uses (id, name, channels, sampleRate, saved: chosen with osc_set_audio_device), or null with `audioDeviceProblem`.',
  input: z.object({
    deviceId: deviceIdArg,
    source: recordSourceArg,
    approve: z
      .array(z.string())
      .optional()
      .describe('Suggestion ids to make from now on'),
    decline: z
      .array(z.string())
      .optional()
      .describe('Suggestion ids to skip from now on'),
    forget: z
      .boolean()
      .default(false)
      .describe('Forget the choice: the next recording asks again'),
    audioInBackups: z
      .boolean()
      .optional()
      .describe(
        "Also copy the recordings' audio into local backups (large); off by default",
      ),
  }),
  permission: 'mixing.view',
  run: async (
    { deviceId, source, approve, decline, forget, audioInBackups },
    caller,
  ) => {
    checkDeviceId(deviceId)
    const decides = Boolean(approve?.length || decline?.length)
    if (audioInBackups !== undefined) {
      requirePermission(caller, 'mixing.setup', 'Choosing what backups keep')
      setBackupAudio(audioInBackups)
    }
    if (forget || decides) {
      requirePermission(
        caller,
        'mixing.control',
        'Changing the recording settings',
      )
    }
    if (forget) deleteRecordingPrefs(currentConsole().key)
    if (decides)
      await decideRecordingRouting(approve ?? [], decline ?? [], source)
    if (forget || decides || audioInBackups !== undefined) {
      emitMixingEvent({ type: 'recordings' })
    }
    const connected = currentSession()
      ? { ...(await getUsbRouting(source)), ...(await recordingCard()) }
      : {}
    return { ...connected, audioInBackups: getBackupAudio() }
  },
})
