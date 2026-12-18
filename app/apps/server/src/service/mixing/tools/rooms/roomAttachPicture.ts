import { existsSync, readFileSync, statSync } from 'node:fs'
import { basename, isAbsolute } from 'node:path'
import { z } from 'zod'

import { MixingInputError } from '../../console/mixingErrors'
import { defineTool } from '../../mcp/defineTool'
import { attachPicture } from '../../rooms/attachPicture'
import { requireRoom } from '../../rooms/requireRoom'
import { roomIdInput } from '../../rooms/schemas'

/** The picture's name and bytes: a file an agent names on this computer, or an upload. */
function pictureData(
  input: { path?: string; dataBase64?: string; fileName?: string },
  agent: boolean,
): { fileName: string; data: Uint8Array } {
  if (input.path) {
    if (!agent) {
      throw new MixingInputError(
        'Only an agent on this computer can attach a picture by path; upload it instead (dataBase64 and fileName)',
      )
    }
    if (
      !isAbsolute(input.path) ||
      !existsSync(input.path) ||
      !statSync(input.path).isFile()
    ) {
      throw new MixingInputError(`Not a file: ${input.path}`)
    }
    return { fileName: basename(input.path), data: readFileSync(input.path) }
  }
  if (input.dataBase64 && input.fileName) {
    const base64 = input.dataBase64.replace(/^data:[^,]*,/, '')
    return {
      fileName: basename(input.fileName),
      data: Buffer.from(base64, 'base64'),
    }
  }
  throw new MixingInputError(
    'Give either path, or dataBase64 together with fileName',
  )
}

export const roomAttachPictureTool = defineTool({
  name: 'room_attach_picture',
  description:
    "Attach a picture of the room: a copy is stored with the room. Give path (an image file on this computer) or dataBase64 + fileName. Then look at it (room_read_image) and refresh the room's description (room_set_description).",
  input: z.object({
    roomId: roomIdInput,
    path: z
      .string()
      .optional()
      .describe(
        'Absolute path of an image on this computer (jpg, png, heic, webp…)',
      ),
    dataBase64: z
      .string()
      .optional()
      .describe('The image bytes as base64 (instead of path)'),
    fileName: z
      .string()
      .optional()
      .describe('The file name for dataBase64, e.g. "front-wall.jpg"'),
    caption: z
      .string()
      .optional()
      .describe('What it shows, e.g. "the stage from the mixing desk"'),
  }),
  permission: 'mixing.setup',
  run: ({ roomId, caption, ...input }, caller) => {
    const { fileName, data } = pictureData(input, caller.kind === 'agent')
    return attachPicture(requireRoom(roomId).id, fileName, data, caption)
  },
})
