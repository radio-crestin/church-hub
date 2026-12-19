export type FixtureScreenType = 'primary' | 'stage' | 'livestream' | 'kiosk'

/**
 * One screen of default-screens.json: what seed-screens reads and
 * dump-fixtures writes. Optional for older fixture files; a dump writes every
 * field (`Required<ScreenFixture>`), so a field added here is never dropped.
 */
export interface ScreenFixture {
  name: string
  type: FixtureScreenType
  isActive: boolean
  openMode: string
  isFullscreen: boolean
  closeOnEscape?: boolean
  alwaysOnTop?: boolean
  isPreviewScreen?: boolean
  openOnStartup?: boolean
  /** Chords above the lyrics; such a screen starts from the bundled Chords design. */
  showChords?: boolean
  sortOrder: number
}
