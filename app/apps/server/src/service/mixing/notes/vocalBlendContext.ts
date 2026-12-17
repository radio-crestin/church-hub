import { guessVoiceRole } from './guessVoiceRole'
import { listSoundNotes } from './listSoundNotes'
import { requireSong } from './requireSong'
import type { SoundNote } from './types'
import { COMPETING_NAME, VOICE_ROLES, type VoiceRole } from './voiceNames'
import { mixTargetKey } from '../changes/mixValueKey'
import { getMixingStatus, readMixState } from '../console/consoleConnection'
import { requireRoom } from '../memory'
import type { MixStrip, StripTarget } from '../types'

export interface VocalBlendQuery {
  roomId?: string
  bandId?: string
  songId?: number
  event?: string
  /** Newest notes per subject (default 20). */
  noteLimit?: number
}

export interface Singer {
  strip: string
  name: string
  role: VoiceRole
  on: boolean
  level: number
  notes: SoundNote[]
}

const key = (strip: MixStrip) =>
  mixTargetKey({ kind: strip.kind, number: strip.number } as StripTarget)

/**
 * What the vocal-blend playbook reads first, from what Church Hub knows now:
 * the room, the song, the console's channels that look like voices with
 * their level and their sound notes, the instruments to carve space against,
 * and the band's and the song's notes.
 */
export function vocalBlendContext(query: VocalBlendQuery) {
  const room = requireRoom(query.roomId)
  const song =
    query.songId === undefined ? undefined : requireSong(query.songId)
  const limit = query.noteLimit ?? 20
  const connected = getMixingStatus().state === 'connected'
  const state = connected ? readMixState() : null
  const inputs = state
    ? [...state.channels, ...state.returns.filter((s) => s.kind === 'auxin')]
    : []
  const singers = inputs
    .flatMap((strip): Singer[] => {
      const role = guessVoiceRole(strip.name)
      if (!role) return []
      const stripKey = key(strip)
      return [
        {
          strip: stripKey,
          name: strip.name,
          role,
          on: strip.on,
          level: strip.level,
          notes: listSoundNotes({ strip: stripKey, limit }),
        },
      ]
    })
    .sort((a, b) => VOICE_ROLES.indexOf(a.role) - VOICE_ROLES.indexOf(b.role))
  const competing = inputs
    .filter(
      (strip) => COMPETING_NAME.test(strip.name) && !guessVoiceRole(strip.name),
    )
    .map((strip) => ({ strip: key(strip), name: strip.name }))
  return {
    room,
    ...(song && { song }),
    ...(query.bandId && { band: { id: query.bandId } }),
    ...(query.event && { event: query.event }),
    singers,
    competing,
    bandNotes: query.bandId
      ? listSoundNotes({ bandId: query.bandId, limit }).filter(
          (n) => n.songId === null,
        )
      : [],
    songNotes: song ? listSoundNotes({ songId: song.id, limit }) : [],
    warnings: [
      "No performers in Church Hub yet: singers are guessed from the console's channel names (Vox, Vocal, Voice, BV, Choir, Cor, Solist, Preacher, Amvon…). Ask the user when a guess looks wrong.",
      ...(connected
        ? []
        : [
            'The console is not connected: no channels to read. Connect it (or the practice mixer) and call again.',
          ]),
      ...(connected && singers.length === 0
        ? [
            "No channel is named like a voice: ask the user which channels are the singers', or name them on the console.",
          ]
        : []),
      ...(query.bandId
        ? [
            'Church Hub has no bands yet: bandNotes are the sound notes written with this bandId.',
          ]
        : []),
    ],
  }
}
