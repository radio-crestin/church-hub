// Types

// Alternate titles (the names a song is also known by)
export {
  type AlternateTitleEntry,
  type BackfillAlternateTitlesResult,
  backfillAlternateTitles,
} from './backfillAlternateTitles'
// Categories
export {
  deleteCategory,
  deleteUncategorizedSongs,
  getAllCategories,
  getCategoryById,
  reorderCategories,
  upsertCategory,
} from './categories'
// Discovery (external-source import)
export {
  createExactMatcher,
  type ExactMatcher,
  keepNotInLibrary,
  matchCandidatesAgainstLibrary,
  matchVersions,
} from './discovery'
export {
  completeSongReplacement,
  type ReplaceSongReferencesResult,
} from './replaceSongReferences'
// Search
export {
  batchUpdateSearchIndex,
  clearSearchCache,
  rebuildSearchIndex,
  removeFromSearchIndex,
  updateSearchIndex,
  updateSearchIndexByCategory,
  warmupSearchIndex,
} from './search'
// Song Groups (versions)
export {
  getGroupForSong,
  getSimilarSongs,
  getSongGroupWithMembers,
  getVersionCounts,
  linkSongs,
  mergeGroups,
  setPrimarySong,
  unlinkSong,
} from './song-groups'
export { searchSongs } from './song-search/searchSongs'
// Song Slides
export {
  cloneSongSlide,
  deleteSongSlide,
  getSlidesBySongId,
  getSlidesBySongIds,
  getSongSlideById,
  reorderSongSlides,
  upsertSongSlide,
} from './song-slides'
// Songs on the same theme
export { findSameThemeSongs } from './song-themes/findSameThemeSongs'
// The library's version index, shared with the song updates' worker
export {
  borrowLibraryVersionIndexFrom,
  builtLibraryVersionIndex,
  type LibraryVersionIndex,
  prepareLibraryVersionIndex,
  refreshLibrarySong,
  takeChangedLibrarySongs,
  trackLibrarySongChanges,
  warmUpLibraryVersionIndex,
} from './song-versions/libraryVersionIndex'
// Songs
export {
  batchImportSongs,
  DEFAULT_SONGS_PAGE_SIZE,
  deleteSong,
  deleteSongsByIds,
  getAllSongsWithSlides,
  getSongById,
  getSongsPaginated,
  getSongWithSlides,
  type PaginatedSongsResult,
  resetSongPresentationCount,
  type SongFilters,
  upsertSong,
} from './songs'
export * from './source-link'
// Tags
export {
  deleteTag,
  getAllTags,
  getTagsBySongId,
  getTagsBySongIds,
  reorderTags,
  setSongTags,
  upsertTag,
} from './tags'
export type {
  BatchImportResult,
  BatchImportSongInput,
  DiscoveryCandidateInput,
  DiscoveryMatchResult,
  DiscoveryMatchVerdict,
  OperationResult,
  ReorderCategoriesInput,
  ReorderSongSlidesInput,
  ReorderTagsInput,
  Song,
  SongCategory,
  SongCategoryRecord,
  SongGroup,
  SongGroupMember,
  SongGroupRecord,
  SongGroupWithMembers,
  SongRecord,
  SongSearchResult,
  SongSlide,
  SongSlideRecord,
  SongTag,
  SongVersionSuggestion,
  SongWithSlides,
  UpsertCategoryInput,
  UpsertSongGroupInput,
  UpsertSongInput,
  UpsertSongSlideInput,
  UpsertTagInput,
} from './types'
// Per-song background override
export { validateCategoryInput } from './validateCategoryInput'
export { validateSongBackground } from './validateSongBackground'
