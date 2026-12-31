import { useQueryClient } from '@tanstack/react-query'
import { useState } from 'react'
import { useTranslation } from 'react-i18next'

import { useToast } from '~/ui/toast'
import { booksQuery } from '../../../bible/hooks/useBooks'
import { selectedTranslationIdsQuery } from '../../../bible/hooks/useSelectedBibleTranslations'
import { getTranslationById } from '../../../bible/service/bible'
import { searchSongs, upsertSong } from '../../../songs/service/songs'
import { saveSongKeyLines } from '../../service/saveSongKeyLines'
import { replaceScheduleItems } from '../../service/schedules'
import type { MissingSongItem, ScheduleItem } from '../../types'
import { changedKeyLines } from '../../utils/changedKeyLines'
import { noteOf, type ParsedScheduleItem } from '../../utils/parseScheduleText'
import type { ItemToSave, TextProblem } from '../types'
import { readTextPassage, type TextBible } from '../utils/readTextPassage'

/** What a song line without an id becomes, by its title. */
type SongChoice = NonNullable<MissingSongItem['resolved']> | { type: 'skip' }

const titleKey = (title: string) => title.toLowerCase()

interface UseSaveScheduleTextOptions {
  scheduleId: number | null
  /** The presentation's entries when the text was opened. */
  openedItems: ScheduleItem[]
  onSaved: () => void
}

/**
 * Saves what "Edit as text" holds. First everything is read: songs that
 * aren't in the library are asked about, and lines that can't be found are
 * told (`problems`). Only then it is saved, all of it or nothing, and an entry
 * whose line stands stays as it is, with its formatting, marks and settings.
 * What others changed since the text was opened stays too: entries they added,
 * and the notes this text didn't change.
 */
export function useSaveScheduleText({
  scheduleId,
  openedItems,
  onSaved,
}: UseSaveScheduleTextOptions) {
  const { t } = useTranslation('schedules')
  const { showToast } = useToast()
  const queryClient = useQueryClient()
  const [isSaving, setIsSaving] = useState(false)
  const [problems, setProblems] = useState<TextProblem[]>([])
  const [missingSongs, setMissingSongs] = useState<MissingSongItem[]>([])

  async function readBible(): Promise<TextBible | null> {
    const [id] = await queryClient.fetchQuery(selectedTranslationIdsQuery())
    if (!id) return null
    const [books, translation] = await Promise.all([
      queryClient.fetchQuery(booksQuery(id)),
      getTranslationById(id),
    ])
    return books.length > 0 ? { books, translation } : null
  }

  /** The library's songs with the titles written without an id. */
  async function findSongs(items: ParsedScheduleItem[]) {
    const choices = new Map<string, SongChoice>()
    const missing = new Map<string, MissingSongItem>()
    const named = items.filter((i) => i.type === 'song' && !i.songId)
    await Promise.all(
      named.map(async ({ content, lineNumber }) => {
        const key = titleKey(content)
        const found = (await searchSongs(content)).find(
          ({ title }) => titleKey(title) === key,
        )
        if (found) choices.set(key, { type: 'existing', songId: found.id })
        else missing.set(key, { title: content, lineNumber })
      }),
    )
    return { choices, missing: [...missing.values()] }
  }

  /** Every line as it is saved, and those that can't be found. */
  function readLines(items: ParsedScheduleItem[], bible: TextBible | null) {
    const passages = new Map<ParsedScheduleItem, ItemToSave>()
    const found: TextProblem[] = []
    const left = new Set(openedItems.map(({ id }) => id))
    for (const item of items) {
      if (item.itemId !== undefined) {
        // Not here, or on two lines.
        if (!left.delete(item.itemId)) {
          const { lineNumber, content } = item
          found.push({ lineNumber, content, error: 'itemNotFound' })
        }
      } else if (
        item.type === 'bible_passage' ||
        item.type === 'versete_tineri'
      ) {
        const read = readTextPassage(item, bible)
        if ('problem' in read) found.push(read.problem)
        else passages.set(item, read.input)
      }
    }
    return { passages, found }
  }

  async function createSongs(
    choices: Map<string, SongChoice>,
    titles: string[],
  ) {
    for (const title of new Set(titles)) {
      if (choices.get(titleKey(title))?.type !== 'create') continue
      const created = await upsertSong({ title, slides: [] })
      if (!created.success || !created.data) throw new Error(created.error)
      choices.set(titleKey(title), {
        type: 'existing',
        songId: created.data.id,
      })
      showToast(t('editAsText.messages.songCreated', { title }), 'success')
    }
  }

  async function write(
    items: ParsedScheduleItem[],
    choices: Map<string, SongChoice>,
  ) {
    if (!scheduleId) return
    const { passages, found } = readLines(items, await readBible())
    if (found.length > 0) {
      setProblems(found)
      return
    }
    await createSongs(
      choices,
      items.flatMap((i) => (i.type === 'song' && !i.songId ? i.content : [])),
    )

    // A song's line that changed (its key) is still the same entry.
    const kept = new Set(items.map(({ itemId }) => itemId))
    const songEntries = openedItems.filter(
      ({ id, itemType }) => itemType === 'song' && !kept.has(id),
    )
    const entryOfSong = (songId: number) => {
      const at = songEntries.findIndex((entry) => entry.songId === songId)
      return at < 0 ? undefined : songEntries.splice(at, 1)[0].id
    }

    const songIds: (number | undefined)[] = []
    const saved: { lineNumber: number; input: ItemToSave }[] = []
    for (const item of items) {
      const choice: SongChoice | undefined =
        item.type !== 'song'
          ? undefined
          : item.songId
            ? { type: 'existing', songId: item.songId }
            : choices.get(titleKey(item.content))
      const songId = choice?.type === 'existing' ? choice.songId : undefined
      songIds.push(songId)
      if (choice?.type === 'skip') continue
      const input = toInput(item, songId, passages.get(item))
      saved.push({ lineNumber: item.lineNumber, input })
    }

    function toInput(
      item: ParsedScheduleItem,
      songId: number | undefined,
      passage: ItemToSave | undefined,
    ): ItemToSave {
      const keepItemId =
        item.itemId ?? (songId ? entryOfSong(songId) : undefined)
      const note = noteOf(item)
      if (keepItemId !== undefined) {
        const opened = openedItems.find(({ id }) => id === keepItemId)
        return isSameNote(note, opened?.note ?? null)
          ? { keepItemId }
          : { keepItemId, note }
      }
      if (passage) return { ...passage, note }
      if (songId) return { type: 'song', songId, note }
      if (item.type === 'announcement') {
        const slideContent = `<p>${escapeHtml(item.content)}</p>`
        return { type: 'slide', slideType: 'announcement', slideContent, note }
      }
      if (item.type === 'scene') {
        const obsSceneName = item.content
        return { type: 'slide', slideType: 'scene', obsSceneName, note }
      }
      return {
        type: 'slide',
        slideType: 'blank',
        note: noteOf({ ...item, type: 'blank' }),
      }
    }

    await saveSongKeyLines(changedKeyLines(items, songIds, openedItems))
    const result = await replaceScheduleItems(scheduleId, {
      allOrNothing: true,
      openedItemIds: openedItems.map(({ id }) => id),
      items: saved.map(({ input }) => input),
    })
    if (result.skippedItems?.length) {
      setProblems(
        result.skippedItems.map(({ index, reference }) => ({
          lineNumber: saved[index]?.lineNumber ?? 0,
          content: reference,
          error: 'versesNotFound',
        })),
      )
      return
    }
    if (!result.success) throw new Error(result.error)
    showToast(t('editAsText.messages.applied'), 'success')
    onSaved()
  }

  /** While `work` runs the window says it is saving; a failure says so. */
  async function whileSaving(work: () => Promise<void>) {
    setIsSaving(true)
    setProblems([])
    setMissingSongs([])
    try {
      await work()
    } catch {
      showToast(t('editAsText.messages.error'), 'error')
    } finally {
      setIsSaving(false)
    }
  }

  return {
    isSaving,
    problems,
    setProblems,
    missingSongs,
    setMissingSongs,
    save: (items: ParsedScheduleItem[]) =>
      whileSaving(async () => {
        const { choices, missing } = await findSongs(items)
        if (missing.length > 0) setMissingSongs(missing)
        else await write(items, choices)
      }),
    /** Goes on once the missing songs were chosen; one left out is skipped. */
    saveWithSongs: (items: ParsedScheduleItem[], chosen: MissingSongItem[]) =>
      whileSaving(async () => {
        const { choices, missing } = await findSongs(items)
        for (const { title } of missing) {
          const choice = chosen.find((song) => song.title === title)?.resolved
          choices.set(titleKey(title), choice ?? { type: 'skip' })
        }
        await write(items, choices)
      }),
  }
}

/** Whether a note is as it was, but for the spaces a line of text drops. */
function isSameNote(note: string | null, opened: string | null): boolean {
  const bare = (text: string | null) => (text ?? '').replace(/[ \t]+$/gm, '')
  return bare(note) === bare(opened)
}

function escapeHtml(text: string): string {
  return text
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#039;')
}
