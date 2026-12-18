import { eq } from 'drizzle-orm'

import { requireBand } from './requireBand'
import { requireBandSong } from './requireBandSong'
import type { BandSong, BandSongInput } from './types'
import { getDatabase } from '../../../db'
import {
  mixingBandSongs,
  mixingBands,
} from '../../../db/schema/mixing-performers'
import { MixingInputError } from '../console/mixingErrors'
import { emitMixingEvent } from '../mixingEvents'
import { requireSong } from '../notes/requireSong'
import { slugify } from '../slugify'
import { mergeFields } from '../stage/mergeFields'
import { uniqueId } from '../uniqueId'

/** What a library song can't take: its title, key and tempo live in the library. */
function refuseLibraryFields(input: BandSongInput): void {
  const given = [
    input.name !== undefined && 'name',
    input.key !== undefined && 'key',
    input.tempoBpm !== undefined && 'tempoBpm',
  ].filter(Boolean)
  if (given.length)
    throw new MixingInputError(
      `A Church Hub song's title, key and tempo come from the song library: change them there, not here (${given.join(', ')})`,
    )
}

/**
 * Adds a song to a band or changes one: `songId` links a Church Hub song
 * (its title, key and tempo come from the library), `name` makes a
 * sound-only one with its own key and tempo; `target` says where this song
 * differs from the band's sound.
 */
export function setBandSong(bandId: string, input: BandSongInput): BandSong {
  const band = requireBand(bandId)
  const existing =
    input.id !== undefined
      ? requireBandSong(bandId, input.id)
      : input.songId !== undefined
        ? (band.songs.find((s) => s.songId === input.songId) ?? null)
        : null
  const songId = input.songId ?? existing?.songId ?? null
  if (songId !== null) {
    const song = requireSong(songId)
    refuseLibraryFields(input)
    const twin = band.songs.find(
      (s) => s.songId === songId && s.id !== existing?.id,
    )
    if (twin)
      throw new MixingInputError(
        `${band.name} has "${song.title}" already (${twin.id}): change that one`,
      )
  }
  const name = input.name?.trim()
  if (!existing && songId === null && !name)
    throw new MixingInputError(
      'Give songId (a song from the library) or a name (a sound-only song)',
    )
  // A sound-only song keeps "song-12" when library song 12 is deleted: a new link to 12 takes "song-12-2".
  const id =
    existing?.id ??
    uniqueId(songId !== null ? `song-${songId}` : slugify(name ?? ''), (c) =>
      band.songs.some((s) => s.id === c),
    )
  const row = {
    songId,
    name: songId === null ? (name ?? existing?.name ?? null) : null,
    songKey:
      songId === null
        ? input.key === undefined
          ? (existing?.key ?? null)
          : input.key?.trim() || null
        : null,
    tempoBpm:
      songId === null
        ? input.tempoBpm === undefined
          ? (existing?.tempoBpm ?? null)
          : input.tempoBpm === null
            ? null
            : Math.round(input.tempoBpm)
        : null,
    target: JSON.stringify(
      mergeFields(existing?.target ?? {}, input.target ?? {}),
    ),
  }
  const db = getDatabase()
  db.transaction((tx) => {
    tx.insert(mixingBandSongs)
      .values({ id, bandId, createdAt: new Date(), ...row })
      .onConflictDoUpdate({
        target: [mixingBandSongs.bandId, mixingBandSongs.id],
        set: row,
      })
      .run()
    tx.update(mixingBands)
      .set({ updatedAt: new Date() })
      .where(eq(mixingBands.id, bandId))
      .run()
  })
  emitMixingEvent({ type: 'performers' })
  return requireBandSong(bandId, id)
}
