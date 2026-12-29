import { z } from 'zod'

import { passingChanges } from '../../changes/passingChanges'
import { listenThroughLoop } from '../../listen/listenThroughLoop'
import { defineTool } from '../../mcp/defineTool'
import { checkDeviceId } from '../console/checkDeviceId'
import { deviceIdArg } from '../console/schemas'

export const listenTool = defineTool({
  name: 'listen',
  description:
    "Hear a strip the way whoever wears the console's phones hears it: it solos the strip alone, records what comes back on the console's solo loop (the Phones out cabled into two inputs, set with device_update soloLoop) for `seconds`, then puts every solo back exactly as it was. Returns peak, RMS, crest and noise floor at the loop, the console's own meter for the strip over the same seconds, an octave-band spectrum, L/R correlation and balance for a stereo loop, findings in words (clipping, noise, mud, harshness) and notes. Use it before and after an EQ or compressor change, and compare the two takes. Whoever wears the phones hears the solo: refused to an agent while someone has something soloed or a service is live, until the person said yes (personAgreed).",
  input: z.object({
    deviceId: deviceIdArg,
    strip: z
      .string()
      .describe(
        'The strip as the console names it: "ch/05", "bus/1" (X Air) or "bus/01" (X32), "lr" or "main/st", "dca/2", "fxsend/1"',
      ),
    seconds: z.number().min(1).max(30).default(5),
    mode: z
      .enum(['pfl', 'afl'])
      .optional()
      .describe("Pre- or after-fader; left out keeps the console's setting"),
    audioDevice: z
      .string()
      .optional()
      .describe(
        "The computer's audio device the console's USB comes in on (osc_list_audio_devices); found by itself when left out",
      ),
    record: z
      .boolean()
      .default(true)
      .describe(
        'Keep what the loop heard as a recording (its `listen` says the strip, the solo setting and the loop), to compare a later listen with it: recordingId in the answer, open it with recording_analyze or recording_spectrogram. Refused while another recording or the playback runs. false: only the measurements.',
      ),
    name: z
      .string()
      .max(120)
      .optional()
      .describe('The recording\'s name; "Listen: <strip>" when left out'),
    personAgreed: z
      .boolean()
      .default(false)
      .describe(
        'The person said yes to it now, while the headphones are in use or a service is live. Never without asking them',
      ),
  }),
  permission: 'mixing.control',
  run: (
    { deviceId, strip, seconds, mode, audioDevice, record, name, personAgreed },
    caller,
  ) => {
    checkDeviceId(deviceId)
    return passingChanges(() =>
      listenThroughLoop(
        {
          strip,
          seconds,
          mode: mode ?? null,
          audioDevice,
          record,
          name,
          personAgreed,
        },
        caller,
      ),
    )
  },
})
