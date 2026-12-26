import soundFont from './assets/FluidR3-GM.sf3' with { type: 'file' }

/** Names the SoundFont in the cached audio's file names: a new one renders again. */
export const SOUND_FONT_ID = 'fluidr3'

/**
 * The General MIDI SoundFont MIDI files are played with: FluidR3 GM by Frank
 * Wen (MIT, see assets/FluidR3-GM-LICENSE.txt), the one the church's own
 * MIDI-to-MP3 converter uses (scripts/convert-midi-to-mp3), compressed to SF3
 * (Ogg Vorbis samples, libvorbis quality 6) with spessasynth_core's
 * setSampleFormat: 148 MB as SF2. Embedded in the compiled sidecar; inside
 * it, a `$bunfs` path.
 */
export const SOUND_FONT_PATH: string = soundFont
