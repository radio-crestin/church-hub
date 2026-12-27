import { formatDb } from '~/features/mixing/utils/formatDb'

/** A volume as the editor's field has it, for a sentence: "−2 dB", "−2.5 dB". */
export const volumeText = (level: number): string =>
  `${formatDb(level).replace(/\.0$/, '').replace('-', '−')} dB`
