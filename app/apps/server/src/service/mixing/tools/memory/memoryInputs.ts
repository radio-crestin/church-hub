import { z } from 'zod'

/** What every memory tool tells agents about rows. */
export const ROWS =
  'Rows are "- YYYY-MM-DD · topic · text (author)" under Pinned (the user marked them important: read them first), Observations and History. The user may edit or delete any row, and edit the summary sections: what they changed wins. Never re-add what they removed; if you disagree with them, add a new observation saying why.'

export const DEVICE_TOPICS =
  'model, firmware, quirk, channel, preamp, fx, usb, network, works, avoid, change'
export const ROOM_TOPICS =
  'acoustics, speakers, mics, band, feedback, works, avoid, change'
export const AGENT_TOPICS = 'preference, rule, sound, workflow, avoid'

export const deviceIdField = z
  .string()
  .min(1)
  .optional()
  .describe(
    'The saved console\'s id (osc_list_devices), or "virtual" for the broadcast mix (device_add_software_mixer); default: the chosen console',
  )

export const roomIdField = z
  .string()
  .min(1)
  .optional()
  .describe("The room's id (room_list); default: the active console's room")

/** An observation's fields, with the topics to suggest. */
export const observationFields = (topics: string) => ({
  text: z
    .string()
    .min(1)
    .describe(
      'Just the finding, self-contained and specific (numbers, channel names, what to do about it). No date, no topic, no author mark and no "(replaces …)" note: the server adds those itself, and strips them when they come in.',
    ),
  topic: z.string().min(1).describe(`One word to grep by: ${topics}`),
  replaces: z
    .string()
    .optional()
    .describe(
      "When this makes one of the agents' earlier rows untrue: part of that row's text (unique). It moves to History verbatim and the new row says it replaced it. Don't copy its ending into `text`. Rows the user wrote or edited can't be replaced.",
    ),
})

/** Which memory the app's tools change. */
export const targetFields = {
  scope: z
    .enum(['agent', 'device', 'room'])
    .describe("The agent's own memory, a console's, or a room's"),
  deviceId: deviceIdField.describe(
    'For scope "device": the saved console\'s id; default: the chosen console',
  ),
  roomId: roomIdField.describe(
    'For scope "room": the room\'s id; default: the active console\'s room',
  ),
}
