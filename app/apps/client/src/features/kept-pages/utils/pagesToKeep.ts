import { isTouchScreen } from '~/utils/isTouchScreen'

const FEW_PAGES = 4

/**
 * How many pages stay ready. A computer keeps all of them, a small one too:
 * hidden, a page does no work and takes about 1 MB. A phone or a tablet keeps
 * the last few: its system starts an app that takes too much memory over, and
 * everything typed would go.
 */
export const pagesToKeep = (): number =>
  isTouchScreen() ? FEW_PAGES : Number.POSITIVE_INFINITY
