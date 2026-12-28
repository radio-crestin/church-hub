import { mkdirSync, writeFileSync } from 'node:fs'
import { dirname } from 'node:path'

import { TEST_SOUND_CARDS_FILE } from '../../playwright.config'

/**
 * Sound cards that aren't there, plugged into the test server's computer
 * (audio-io's test cards): input n of one plays a sine of n times `hz` at
 * `db`, on a clock `ppm` off the computer's. Plugged in as `test:<id>`; one
 * that is `unplugged` goes as if its cable were pulled; a `slow` one takes a
 * second to open.
 */
export interface TestSoundCard {
  id: string
  name: string
  inputs: number
  rate: number
  hz: number
  db: number
  ppm?: number
  unplugged?: boolean
  slow?: boolean
}

/** Plugs in exactly these; none takes them all away. */
export function plugSoundCards(cards: TestSoundCard[]): void {
  mkdirSync(dirname(TEST_SOUND_CARDS_FILE), { recursive: true })
  writeFileSync(TEST_SOUND_CARDS_FILE, JSON.stringify(cards))
}
