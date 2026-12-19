// Church Hub's own: where the practice mixer keeps its scene.

/** One named scene of the practice mixer, as .scn lines: null until first written. */
export interface SceneStore {
  read(): string[] | null
  write(lines: string[]): void
  /** Changes whenever the scene is written, by this process or another: read again only then. */
  stamp(): string
}

/** Opens the scene of the mixer named `name`. */
export type SceneStores = (name: string) => SceneStore
