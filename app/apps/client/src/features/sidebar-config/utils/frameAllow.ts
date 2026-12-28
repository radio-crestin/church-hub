import { SILENT_WHILE_HIDDEN } from '~/features/kept-pages/utils/silentWhileHidden'

/** What a custom page's iframe may do; no camera, no microphone. */
export const FRAME_ALLOW = `clipboard-write; clipboard-read; fullscreen; ${SILENT_WHILE_HIDDEN}`
