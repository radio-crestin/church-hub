import type { APIRequestContext, Page } from '@playwright/test'

import type { Hand } from './hand'
import type { WrittenNotesLanguage } from '../../src/features/release-notes/types'
import type { Demo } from '../screenshot-demo'

export type Language = WrittenNotesLanguage

/** A sentence in both languages: English by the agent, Romanian by Codex. */
export type InBoth = Record<Language, string>

/** What a scene is filmed with. */
export interface Stage {
  page: Page
  /** The server, as its administrator: to set the scene. */
  api: APIRequestContext
  demo: Demo
  /** Where it writes the files it needs (its music). */
  filesDir: string
  language: Language
  hand: Hand
  /** The clip starts here: call it once the page shows what it should. */
  start: () => void
  /** And ends here, where the scene still has something to put away. */
  stop: () => void
}

/** One change, shown in the running app while the voice explains it. */
export interface Scene {
  /** Names its files; film it alone with `make-videos <version> <id>`. */
  id: string
  /** Which of the version's highlights it shows, from 0: its caption. */
  highlight: number
  say: InBoth
  /** Plays the clip faster than it was filmed (1.3); 1 by default. */
  speed?: number
  /** Its last frame is the picture shown before the video is played. */
  isPoster?: boolean
  film: (stage: Stage) => Promise<void>
}

export interface VideoScript {
  version: string
  intro: InBoth
  scenes: Scene[]
}
