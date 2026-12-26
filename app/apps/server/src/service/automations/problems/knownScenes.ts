import { readSceneRows } from './readSceneRows'

/** The names OBS gives the scenes Church Hub knows. */
export const knownScenes = () =>
  new Set(readSceneRows().map(({ name }) => name))
