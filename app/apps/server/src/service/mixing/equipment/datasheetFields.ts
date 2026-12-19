/** The fields to fill from the datasheet while still empty: a measurement mic's... */
export const MIC_DATASHEET_FIELDS = [
  'pattern',
  'connection',
  'frequencyRange',
  'sensitivity',
  'maxSplDb',
  'impedanceOhms',
  'phantomPower',
  'selfNoiseDbA',
  'responseDeviations',
] as const

/** ...a stage mic's (its response curve only from a datasheet chart or a published measurement)... */
export const STAGE_MIC_DATASHEET_FIELDS = [
  'micType',
  'polarPatterns',
  'frequencyRange',
  'sensitivity',
  'phantomPower',
  'impedanceOhms',
  'typicalUses',
  'frequencyResponse',
] as const

/** ...and a speaker's. */
export const SPEAKER_DATASHEET_FIELDS = [
  'amplification',
  'category',
  'drivers',
  'frequencyRange3Db',
  'frequencyRange10Db',
  'maxSplDb',
  'dispersion',
  'crossover',
  'dspControls',
  'weightKg',
  'mounting',
] as const
