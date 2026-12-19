import { bandGetTool } from './bandGet'
import { bandListTool } from './bandList'
import { bandRemoveTool } from './bandRemove'
import { bandSetTool } from './bandSet'
import { performerGetTool } from './performerGet'
import { performerImportFromRoomTool } from './performerImportFromRoom'
import { performerListTool } from './performerList'
import { performerRemoveTool } from './performerRemove'
import { performerSaveSettingsTool } from './performerSaveSettings'
import { performerSetTool } from './performerSet'
import { roomLinkPerformerTool } from './roomLinkPerformer'
import { roomSetSingerTool } from './roomSetSinger'
import { roomUnlinkPerformerTool } from './roomUnlinkPerformer'
import { songRemoveTool } from './songRemove'
import { songRestoreTool } from './songRestore'
import { songSetTool } from './songSet'

/** Performers, bands and their songs, and who stands at which mic (AI Mixing's performer-tools). */
export const performersTools = [
  performerListTool,
  performerGetTool,
  performerSetTool,
  performerRemoveTool,
  performerSaveSettingsTool,
  performerImportFromRoomTool,
  roomLinkPerformerTool,
  roomUnlinkPerformerTool,
  roomSetSingerTool,
  bandListTool,
  bandGetTool,
  bandSetTool,
  bandRemoveTool,
  songSetTool,
  songRemoveTool,
  songRestoreTool,
] as const
