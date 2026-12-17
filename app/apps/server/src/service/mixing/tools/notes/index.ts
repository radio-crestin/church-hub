import { soundNoteAddTool } from './soundNoteAdd'
import { soundNoteDeleteTool } from './soundNoteDelete'
import { soundNotesGetTool } from './soundNotesGet'
import { soundNoteUpdateTool } from './soundNoteUpdate'
import { vocalBlendContextTool } from './vocalBlendContext'

/** The sound-note tools and vocal_blend_context (AI Mixing's performer-tools, as far as Church Hub has them). */
export const notesTools = [
  soundNotesGetTool,
  soundNoteAddTool,
  soundNoteUpdateTool,
  soundNoteDeleteTool,
  vocalBlendContextTool,
] as const
