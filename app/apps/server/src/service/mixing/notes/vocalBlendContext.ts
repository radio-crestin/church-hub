import { guessVoiceRole } from './guessVoiceRole'
import { listSoundNotes } from './listSoundNotes'
import { requireSong } from './requireSong'
import type { SoundNote } from './types'
import { COMPETING_NAME, VOICE_ROLES, type VoiceRole } from './voiceNames'
import { mixTargetKey } from '../changes/mixValueKey'
import { getMixingStatus, readMixState } from '../console/consoleConnection'
import { MixingInputError } from '../console/mixingErrors'
import { requireRoom } from '../memory'
import { requireBand, requireBandSong, songKey } from '../performers'
import { stageSingers } from '../performers/stageSingers'
import { readStage } from '../stage'
import type { MixStrip, StripTarget } from '../types'

export interface VocalBlendQuery {
  roomId?: string
  bandId?: string
  /** A Church Hub song (a band's song from the library), or with bandSongId a band's sound-only song. */
  songId?: number
  bandSongId?: string
  event?: string
  /** Newest notes per subject (default 20). */
  noteLimit?: number
}

/** A channel named like a voice that no performer on the stage sings into. */
export interface GuessedSinger {
  strip: string
  name: string
  role: VoiceRole
  on: boolean
  level: number
  notes: SoundNote[]
}

const COMPETING_KINDS = ['guitar-amp', 'acoustic-guitar', 'keys', 'piano']

const key = (strip: MixStrip) =>
  mixTargetKey({ kind: strip.kind, number: strip.number } as StripTarget)

/**
 * What the vocal-blend playbook reads first: who sings on which mic and
 * channel (the stage's performers, for this song or event), each voice with
 * its starting point, mic profile, sound notes and saved settings, the
 * band's or song's target, the instruments to carve space against, and the
 * channels named like voices that no performer is on yet.
 */
export function vocalBlendContext(query: VocalBlendQuery) {
  const room = requireRoom(query.roomId)
  const limit = query.noteLimit ?? 20
  if (query.bandSongId && !query.bandId)
    throw new MixingInputError("A band's song needs its bandId")
  const band = query.bandId ? requireBand(query.bandId) : undefined
  // A library song the band has not added yet still counts as the song.
  const bandSong = query.bandSongId
    ? requireBandSong(query.bandId as string, query.bandSongId)
    : band?.songs.find((s) => s.songId === query.songId && s.songId !== null)
  const song =
    query.songId !== undefined && !bandSong
      ? requireSong(query.songId)
      : undefined
  const when = {
    ...(band && bandSong && { song: songKey(band.id, bandSong.id) }),
    ...(query.event && { event: query.event }),
  }
  const stage = readStage(room.id)
  const connected = getMixingStatus().state === 'connected'
  const state = connected ? readMixState() : null
  const strips = state
    ? [...state.channels, ...state.returns.filter((s) => s.kind === 'auxin')]
    : []
  const stripOf = (channel?: number) =>
    strips.find((s) => s.kind === 'channel' && s.number === channel)

  const singers = stageSingers(stage, when, band?.id, limit).map((singer) => {
    const strip = stripOf(singer.mics.find((m) => m.channel)?.channel)
    return strip
      ? { ...singer, strip: key(strip), on: strip.on, level: strip.level }
      : singer
  })
  const sung = new Set(singers.flatMap((s) => s.mics.map((m) => m.channel)))
  const guessedSingers = strips
    .filter((strip) => !(strip.kind === 'channel' && sung.has(strip.number)))
    .flatMap((strip): GuessedSinger[] => {
      const role = guessVoiceRole(strip.name)
      if (!role) return []
      return [
        {
          strip: key(strip),
          name: strip.name,
          role,
          on: strip.on,
          level: strip.level,
          notes: listSoundNotes({ strip: key(strip), limit }),
        },
      ]
    })
    .sort((a, b) => VOICE_ROLES.indexOf(a.role) - VOICE_ROLES.indexOf(b.role))
  const competing = [
    ...stage.sources
      .filter((s) => COMPETING_KINDS.includes(s.kind))
      .map((s) => ({
        sourceId: s.id,
        name: s.name,
        kind: s.kind,
        channels: [
          ...new Set([
            ...stage.mics
              .filter((m) => m.sourceId === s.id && m.input)
              .map((m) => m.input?.channel as number),
            ...(s.inputs ?? []).map((i) => i.channel),
          ]),
        ].sort((a, b) => a - b),
      })),
    ...strips
      .filter(
        (strip) =>
          COMPETING_NAME.test(strip.name) && !guessVoiceRole(strip.name),
      )
      .map((strip) => ({ strip: key(strip), name: strip.name })),
  ]
  const songNotes = bandSong
    ? bandSong.songId !== null
      ? listSoundNotes({ songId: bandSong.songId, limit })
      : listSoundNotes({ bandId: band?.id, bandSongId: bandSong.id, limit })
    : song
      ? listSoundNotes({ songId: song.id, limit })
      : []
  return {
    room,
    ...(band && { band: { id: band.id, name: band.name } }),
    ...(bandSong && { song: bandSong }),
    ...(song && { song }),
    ...(query.event && { event: query.event }),
    ...(band && { target: { ...band.target, ...bandSong?.target } }),
    singers,
    guessedSingers,
    competing,
    bandNotes: band
      ? listSoundNotes({ bandId: band.id, limit }).filter(
          (n) => n.songId === null && n.bandSongId === null,
        )
      : [],
    songNotes,
    warnings: [
      ...(singers.length === 0
        ? [
            'No performers on the stage: add them (performer_set, then room_link_performer, or performer_import_from_room). Until then singers are guessed from the channel names (guessedSingers).',
          ]
        : []),
      ...(guessedSingers.length > 0 && singers.length > 0
        ? [
            `${guessedSingers.length} channel(s) are named like a voice but no performer sings into them: ask who it is and link them (room_link_performer).`,
          ]
        : []),
      ...singers
        .filter((s) => s.mics.length === 0)
        .map(
          (s) =>
            `${s.name} has no mic on the stage: room_link_performer micIds`,
        ),
      ...singers.flatMap((s) =>
        s.mics
          .filter((m) => m.channel === undefined)
          .map(
            (m) =>
              `${s.name}'s mic "${m.name}" has no channel: room_set_mic input`,
          ),
      ),
      ...singers
        .filter((s) => !s.performer.voice.type && s.role !== 'instrumentalist')
        .map(
          (s) =>
            `${s.name}'s voice type is not known: ask the user (it sets the high-pass)`,
        ),
      ...(connected
        ? []
        : [
            'The console is not connected: no levels to read. Connect it (or the practice mixer) and call again.',
          ]),
    ],
  }
}
