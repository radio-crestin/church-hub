// Church Hub's own: where the demo mixer keeps its scene.

/** One named scene of the demo mixer, as .scn lines: null until first written. */
export interface SceneStore {
  read(): string[] | null
  write(lines: string[]): void
}

/** Opens the scene of the mixer named `name`. */
export type SceneStores = (name: string) => SceneStore
