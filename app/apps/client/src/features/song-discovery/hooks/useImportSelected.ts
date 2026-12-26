import { useMutation, useQueryClient } from '@tanstack/react-query'

import {
  type BatchImportInput,
  useBatchImportSongs,
} from '~/features/song-import'
import { useCategories, useUpsertCategory } from '~/features/songs/hooks'
import type { SongSource } from '../providers'
import { lackingSongsInFull } from '../service/lackingSongsInFull'
import { LACKING_SONGS_PER_READ } from '../service/songSourcesApi'
import type { StagingItem } from '../types'
import { buildDraft } from '../utils/buildDraft'
import { toBatchSong } from '../utils/toBatchSong'

/**
 * Imports the picked songs through the batch import, some hundreds at a
 * time: a song with no category goes to its source's category, created the
 * first time. `overwriteDuplicates` stays off: the list holds only songs the
 * library lacks, so the server's insert/skip dedup is just a safety net.
 * Returns the imported songs' tempIds.
 */
export function useImportSelected(sources: SongSource[]) {
  const queryClient = useQueryClient()
  const { data: categories } = useCategories()
  const { mutateAsync: upsertCategory } = useUpsertCategory()
  const { batchImport } = useBatchImportSongs()

  const ownCategoryId = async ({ categoryName }: SongSource) => {
    const known = categories?.find((c) => c.name === categoryName)
    if (known) return known.id
    const created = await upsertCategory({ name: categoryName })
    return created.category?.id ?? null
  }

  /** Some songs of one source; those without a category go to `ownCategory`. */
  const importSongs = async (
    source: SongSource,
    items: StagingItem[],
    ownCategory: number | null,
  ): Promise<string[]> => {
    const songs = await lackingSongsInFull(source.id, items)
    const byCategory = new Map<number | null, BatchImportInput['songs']>()
    const imported: string[] = []
    for (const item of items) {
      const song = songs.get(item.tempId)
      if (!song) continue
      const draft = item.draft ?? buildDraft(song.candidate, ownCategory)
      const categoryId = draft.categoryId ?? ownCategory
      byCategory.set(categoryId, [
        ...(byCategory.get(categoryId) ?? []),
        toBatchSong(source, item, song.candidate, draft),
      ])
      imported.push(item.tempId)
    }
    for (const [categoryId, batch] of byCategory) {
      await batchImport(
        { songs: batch, categoryId },
        { overwriteDuplicates: false, skipManuallyEdited: false },
      )
    }
    return imported
  }

  const importAll = useMutation({
    mutationFn: async (picked: StagingItem[]): Promise<string[]> => {
      const imported: string[] = []
      for (const source of sources) {
        const items = picked.filter((item) => item.sourceId === source.id)
        if (items.length === 0) continue
        const ownCategory = items.every((i) => i.draft?.categoryId != null)
          ? null
          : await ownCategoryId(source)
        for (let i = 0; i < items.length; i += LACKING_SONGS_PER_READ) {
          const batch = items.slice(i, i + LACKING_SONGS_PER_READ)
          imported.push(...(await importSongs(source, batch, ownCategory)))
        }
      }
      return imported
    },
    onSettled: () => {
      void queryClient.invalidateQueries({ queryKey: ['songs'] })
      void queryClient.invalidateQueries({ queryKey: ['song-tags'] })
    },
  })

  return {
    importSelected: importAll.mutateAsync,
    isImporting: importAll.isPending,
  }
}
