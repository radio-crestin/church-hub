import { existsSync } from 'node:fs'

import { flattenScheduleItems } from './flattenScheduleItems'
import { midiAudioOf } from './midiAudioOf'
import type { ScheduleItem } from './types'
import { createLogger } from '../../utils/logger'
import { midiFilePath, renderMidiAudio } from '../midi-audio'

const logger = createLogger('schedules')

/**
 * Makes the audio of a presentation's MIDI files that isn't cached (any
 * more, or with this version's sounds), so each starts with its slides.
 */
export function prepareScheduleMidi(items: ScheduleItem[]): void {
  for (const { midi } of flattenScheduleItems(items)) {
    if (!midi || !existsSync(midiFilePath(midi.hash))) continue
    renderMidiAudio(midiAudioOf(midi)).catch((error) => {
      logger.error(`Rendering MIDI ${midi.fileName} failed: ${error}`)
    })
  }
}
