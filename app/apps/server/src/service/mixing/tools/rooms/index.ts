import { roomAcousticsMapTool } from './roomAcousticsMap'
import { roomAttachPictureTool } from './roomAttachPicture'
import { roomCreateTool } from './roomCreate'
import { roomDeleteTool } from './roomDelete'
import { roomGetTool } from './roomGet'
import { roomLinkMeasurementTool } from './roomLinkMeasurement'
import { roomListTool } from './roomList'
import { roomListOutputsTool } from './roomListOutputs'
import { roomPredictAcousticsTool } from './roomPredictAcoustics'
import { roomReadImageTool } from './roomReadImage'
import { roomRemoveMicPositionTool } from './roomRemoveMicPosition'
import { roomRemovePictureTool } from './roomRemovePicture'
import { roomRemoveSpeakerTool } from './roomRemoveSpeaker'
import { roomRenderGeometryTool } from './roomRenderGeometry'
import { roomScreenshotTool } from './roomScreenshot'
import { roomSetDescriptionTool } from './roomSetDescription'
import { roomSetGeometryTool } from './roomSetGeometry'
import { roomSetMicPositionTool } from './roomSetMicPosition'
import { roomSetSpeakerTool } from './roomSetSpeaker'
import { roomUpdateTool } from './roomUpdate'
import { roomUpdatePictureTool } from './roomUpdatePicture'

/** The rooms: their shape, speakers, mic positions, pictures and measurements (AI Mixing's room-tools). */
export const roomsTools = [
  roomListTool,
  roomGetTool,
  roomCreateTool,
  roomUpdateTool,
  roomDeleteTool,
  roomSetGeometryTool,
  roomRenderGeometryTool,
  roomScreenshotTool,
  roomSetDescriptionTool,
  roomAttachPictureTool,
  roomUpdatePictureTool,
  roomRemovePictureTool,
  roomReadImageTool,
  roomListOutputsTool,
  roomSetSpeakerTool,
  roomRemoveSpeakerTool,
  roomSetMicPositionTool,
  roomRemoveMicPositionTool,
  roomLinkMeasurementTool,
  roomPredictAcousticsTool,
  roomAcousticsMapTool,
] as const
