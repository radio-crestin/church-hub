import { z } from 'zod'

/** How every room tool tells agents where things are. */
export const COORDINATES =
  'Coordinates are metres. Origin = front-left floor corner, seen from the listening position facing the front wall (the wall the main speakers have their backs to). x = across the width, left to right; y = from the front wall toward the back; z = height above the floor. So a speaker 1 m from the left wall, 0.5 m from the front wall, 1.8 m high is {x:1, y:0.5, z:1.8}.'

/** The largest room the acoustics maths takes: 100 m a side, every coordinate within ±100 m of the origin. */
export const MAX_ROOM_SIZE_M = 100

const metres = z.number().min(-MAX_ROOM_SIZE_M).max(MAX_ROOM_SIZE_M)
const size = z.number().positive().max(MAX_ROOM_SIZE_M)
const id = z
  .string()
  .regex(/^[a-z0-9][a-z0-9-]*$/, 'use lowercase a-z, 0-9 and dashes')
const material = z.string().min(1).optional()

export const roomIdInput = z
  .string()
  .min(1)
  .optional()
  .describe("The room's id (room_list); default: the active console's room")

export const vec3Input = z.object({ x: metres, y: metres, z: metres })
export const point2Input = z.object({ x: metres, y: metres })

export const positionInput = vec3Input.describe(
  `Position in metres {x, y, z}. ${COORDINATES}`,
)

export const dimensionsInput = z
  .object({
    length: size,
    width: size,
    height: size,
  })
  .describe(
    `Room size in metres (at most ${MAX_ROOM_SIZE_M} each): length = front wall to back wall (y), width = left to right (x), height = floor to ceiling (z)`,
  )

export const speakerRoleInput = z.enum([
  'main-left',
  'main-right',
  'center',
  'sub',
  'surround-left',
  'surround-right',
  'monitor',
  'fill',
  'other',
])

export const mixerOutputInput = z
  .object({
    deviceId: z
      .string()
      .optional()
      .describe("The saved console's id; default: the active console"),
    kind: z.enum([
      'main-l',
      'main-r',
      'main-c',
      'main-lr',
      'bus',
      'matrix',
      'output',
      'usb-interface',
    ]),
    number: z.number().int().positive().optional(),
    physical: z
      .object({
        port: z.enum(['local', 'aux', 'p16', 'main']),
        number: z.number().int().positive(),
        label: z.string().optional(),
      })
      .optional(),
  })
  .describe(
    'The mix that drives it and the socket it leaves from, e.g. {kind:"bus", number:3, physical:{port:"local", number:9}} = Bus 3 on XLR out 9 (room_list_outputs lists them)',
  )

export const ceilingSectionInput = z.object({
  id,
  name: z.string().min(1),
  outline: z.array(vec3Input).min(3),
  material,
  stepMaterial: material.describe(
    'Material of the vertical step rising to this piece from a lower one (e.g. "glass" for a window band)',
  ),
})

export const wallSpecInput = z.object({
  name: z.string().min(1).optional(),
  material,
})

export const extraSurfaceInput = z.object({
  id,
  name: z.string().min(1),
  points: z.array(vec3Input).min(3),
  material,
})

export const measurementKindInput = z.enum([
  'sweep',
  'level-check',
  'verification',
  'other',
])

export const roomCreateInput = z.object({
  name: z
    .string()
    .trim()
    .min(1)
    .describe('What people call it, e.g. "Main hall" or "Youth room"'),
  dimensions: dimensionsInput.optional(),
  materials: z
    .string()
    .optional()
    .describe(
      'Surfaces, furniture and acoustic treatment, e.g. "wood floor, plaster walls, carpet on the stage"',
    ),
  description: z
    .string()
    .optional()
    .describe('Your own written description of the space'),
})

export const roomPatchInput = roomCreateInput.partial().extend({
  micProfileId: z
    .string()
    .min(1)
    .nullable()
    .optional()
    .describe(
      'The measurement mic used here (an equipment profile of kind "mic"); null unlinks it',
    ),
})

export const speakerInput = z.object({
  id: z
    .string()
    .min(1)
    .optional()
    .describe(
      'The speaker to change; omit to add one, its id made from the name',
    ),
  name: z.string().min(1).optional().describe('e.g. "Main L"'),
  role: speakerRoleInput.optional(),
  model: z.string().optional().describe('e.g. "QSC K12.2"'),
  profileId: z
    .string()
    .min(1)
    .nullable()
    .optional()
    .describe(
      'Its speaker profile (equipment, kind "speaker"); null removes it',
    ),
  position: positionInput.optional(),
  aimDeg: z
    .number()
    .finite()
    .optional()
    .describe('Horizontal aim in degrees: 0 = toward +y, positive = toward +x'),
  tiltDeg: z
    .number()
    .min(-90)
    .max(90)
    .optional()
    .describe(
      'Vertical aim in degrees: 0 = level, positive = up (a wedge monitor ~ +35..+45)',
    ),
  group: z
    .string()
    .min(1)
    .nullable()
    .optional()
    .describe(
      'Speakers tuned together (aligned and level-matched), e.g. "mains", "stage monitors"; null removes it',
    ),
  servesPositionId: z
    .string()
    .min(1)
    .nullable()
    .optional()
    .describe(
      "The mic position it is meant for (a monitor's performer spot); null removes it",
    ),
  output: mixerOutputInput.optional(),
  notes: z.string().optional(),
})

export const micPositionInput = z.object({
  id: z
    .string()
    .min(1)
    .optional()
    .describe(
      'The mic position to change; omit to add one, its id made from the name',
    ),
  name: z
    .string()
    .min(1)
    .optional()
    .describe('e.g. "Mix position" or "Row 5 centre"'),
  position: positionInput.optional(),
  primary: z.boolean().optional().describe('The main listening position'),
  notes: z.string().optional(),
})

export const measurementInput = z.object({
  id: id
    .optional()
    .describe('Its id; made from the date and title when omitted'),
  title: z
    .string()
    .min(1)
    .describe('e.g. "Main L+R sweep at the mix position"'),
  kind: measurementKindInput.default('other'),
  date: z.iso.datetime().optional().describe('ISO time; default: now'),
  summary: z
    .string()
    .optional()
    .describe('One paragraph: what was measured and what it showed'),
  speakerIds: z.array(z.string()).optional(),
  micPositionIds: z.array(z.string()).optional(),
})

export const geometryInput = z.object({
  floor: z.array(point2Input).min(3),
  floorMaterial: material,
  walls: z.array(wallSpecInput).optional(),
  ceiling: z.array(ceilingSectionInput).min(1),
  extraSurfaces: z.array(extraSurfaceInput).optional(),
  source: z.string().optional(),
})

export type SpeakerInput = z.infer<typeof speakerInput>
export type MicPositionInput = z.infer<typeof micPositionInput>
export type MeasurementInput = z.infer<typeof measurementInput>
export type RoomCreate = z.infer<typeof roomCreateInput>
export type RoomPatch = z.infer<typeof roomPatchInput>
