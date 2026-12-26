/** Some songs, or all those of a category (null: those without one). */
export type SongsToDelete =
  | { ids: readonly number[] }
  | { categoryId: number | null }
