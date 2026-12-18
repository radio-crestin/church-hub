import { z } from 'zod'

export const setupIdInput = z
  .string()
  .min(1)
  .describe(
    'The setup: its id, its name, or a name it had (capture_list_setups)',
  )

export const captureMicInput = z
  .object({
    name: z
      .string()
      .min(1)
      .describe('The mic\'s make and model: "Behringer ECM8000"'),
    profileId: z
      .string()
      .optional()
      .describe('Its equipment profile, once Church Hub keeps them'),
    connection: z
      .enum(['xlr', 'usb'])
      .default('xlr')
      .describe('XLR into a preamp, or a USB mic that is its own interface'),
    needsPhantom: z
      .boolean()
      .describe(
        'Whether it needs phantom power (condenser measurement mics do; a ribbon mic must never get it)',
      ),
  })
  .describe('The measurement mic')

export const micCalibrationInput = z
  .object({
    source: z
      .string()
      .optional()
      .describe('Where the calibration table comes from: a file path or URL'),
    type: z
      .enum(['generic', 'per-unit'])
      .describe("One table for the model, or this unit's own"),
    serial: z
      .string()
      .optional()
      .describe("The unit's serial number, for a per-unit table"),
    orientationDeg: z
      .union([z.literal(0), z.literal(90)])
      .optional()
      .describe(
        '0 = capsule pointing at the speaker, 90 = pointing at the ceiling',
      ),
    dbfsAt94DbSpl: z
      .number()
      .optional()
      .describe(
        'dBFS the capture reads for a 94 dB SPL tone (a calibrator or an SPL meter)',
      ),
  })
  .describe("The mic's calibration")

export const mixerInputInput = z
  .object({
    deviceId: z
      .string()
      .optional()
      .describe(
        "The console's id (osc_list_devices). Omit it: the chosen console",
      ),
    input: z
      .number()
      .int()
      .min(1)
      .max(32)
      .describe('The console input (socket) the mic is plugged into'),
    channel: z
      .number()
      .int()
      .min(1)
      .max(16)
      .optional()
      .describe(
        "X Air: the channel the mic is heard on, pointed at the input while configured. Default: the input's number (X32: always)",
      ),
    usbChannel: z
      .number()
      .int()
      .min(1)
      .max(18)
      .optional()
      .describe(
        "X Air: the USB send that carries the input socket to the computer while configured. Default: the input's number (X32: always)",
      ),
    phantom: z.boolean().optional().describe('Default: what the mic needs'),
    gainDb: z
      .number()
      .min(-12)
      .max(60)
      .default(30)
      .describe('Preamp gain, dB; 30 is a sane start for an ECM8000'),
  })
  .describe('Route "mixer": where the mic is plugged in')

export const computerAudioInput = z
  .object({
    inputDevice: z
      .string()
      .min(1)
      .describe(
        'The computer\'s audio device that records the mic: "XR18", "X-USB", "Scarlett 2i2 USB"',
      ),
    inputChannel: z
      .number()
      .int()
      .min(1)
      .optional()
      .describe(
        'The device channel carrying the mic (1-based). Route "mixer": default the USB channel of the input',
      ),
    sampleRate: z.number().int().positive().default(48000),
    outputDevice: z
      .string()
      .optional()
      .describe(
        'The device that plays the stimulus; default the input device (keeps the capture sample-synchronous)',
      ),
    referenceChannel: z
      .number()
      .int()
      .min(1)
      .optional()
      .describe('A loopback input channel carrying the stimulus back'),
  })
  .describe('How the computer records the mic')
