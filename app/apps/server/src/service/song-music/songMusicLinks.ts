import { and, eq, ne, notInArray } from 'drizzle-orm'

import { getDatabase } from '../../db'
import { songMusicLinks } from '../../db/schema'

export type SongMusicLink = typeof songMusicLinks.$inferSelect

/** The confirmed link of a file, by its path; null when it has none. */
export function getSongMusicLink(path: string): SongMusicLink | null {
  return (
    getDatabase()
      .select()
      .from(songMusicLinks)
      .where(
        and(
          eq(songMusicLinks.path, path),
          eq(songMusicLinks.status, 'confirmed'),
        ),
      )
      .get() ?? null
  )
}

/** The songs a person said a file doesn't play. */
export function getRejectedSongs(): Map<string, Set<number>> {
  const rows = getDatabase()
    .select({ path: songMusicLinks.path, songId: songMusicLinks.songId })
    .from(songMusicLinks)
    .where(eq(songMusicLinks.status, 'rejected'))
    .all()
  const rejected = new Map<string, Set<number>>()
  for (const { path, songId } of rows) {
    const songIds = rejected.get(path) ?? new Set()
    rejected.set(path, songIds.add(songId))
  }
  return rejected
}

function setStatus(
  path: string,
  songId: number,
  status: SongMusicLink['status'],
): void {
  const updatedAt = new Date()
  getDatabase()
    .insert(songMusicLinks)
    .values({ path, songId, status, updatedAt })
    .onConflictDoUpdate({
      target: [songMusicLinks.path, songMusicLinks.songId],
      set: { status, updatedAt },
    })
    .run()
}

/**
 * Says that a file plays a song, in place of the one it was linked to: that
 * one isn't suggested again. Times set by ear for a pair stay with it, for
 * when it is linked again.
 */
export function linkSongMusic(path: string, songId: number): void {
  getDatabase().transaction((tx) => {
    tx.update(songMusicLinks)
      .set({ status: 'rejected', updatedAt: new Date() })
      .where(
        and(
          eq(songMusicLinks.path, path),
          eq(songMusicLinks.status, 'confirmed'),
          ne(songMusicLinks.songId, songId),
        ),
      )
      .run()
    setStatus(path, songId, 'confirmed')
  })
}

/** Says that a file doesn't play a song, linked or only suggested. */
export function rejectSongMusic(path: string, songId: number): void {
  setStatus(path, songId, 'rejected')
}

/** Saves the times set by ear; null goes back to the ones found. */
export function setLinkTiming(
  linkId: number,
  timing: { verseTimes: number[] | null; repeats: number | null },
): void {
  getDatabase()
    .update(songMusicLinks)
    .set({
      verseTimes: timing.verseTimes ? JSON.stringify(timing.verseTimes) : null,
      repeats: timing.repeats,
      updatedAt: new Date(),
    })
    .where(eq(songMusicLinks.id, linkId))
    .run()
}

/** Keeps the timing found from a file's notes (JSON). */
export function keepFoundTiming(linkId: number, foundTiming: string): void {
  getDatabase()
    .update(songMusicLinks)
    .set({ foundTiming })
    .where(eq(songMusicLinks.id, linkId))
    .run()
}

/**
 * Hands a song's files to the one that takes its place, except those a
 * person already said something about for that one.
 */
export function moveSongMusic(fromSongId: number, toSongId: number): void {
  const db = getDatabase()
  const known = db
    .select({ path: songMusicLinks.path })
    .from(songMusicLinks)
    .where(eq(songMusicLinks.songId, toSongId))
  db.update(songMusicLinks)
    .set({ songId: toSongId, updatedAt: new Date() })
    .where(
      and(
        eq(songMusicLinks.songId, fromSongId),
        notInArray(songMusicLinks.path, known),
      ),
    )
    .run()
}
