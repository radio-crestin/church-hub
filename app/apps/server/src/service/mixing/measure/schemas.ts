import { z } from 'zod'

export const measurementIdInput = z
  .string()
  .regex(/^[a-z0-9][a-z0-9-]*$/, 'use lowercase a-z, 0-9 and dashes')
  .describe("The measurement's id (room_get lists the room's measurements)")

export const allowWhileLiveInput = z
  .boolean()
  .default(false)
  .describe(
    'Only when the user confirmed it: go ahead while the service is streamed or recorded (refused otherwise)',
  )
