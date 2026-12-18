/** A table needs at least this many "frequency dB" rows. */
export const MIN_POINTS = 8
/** A measurement mic's correction beyond this is refused... */
export const MAX_ABS_DB = 30
/** ...and beyond this, questioned. */
export const WARN_ABS_DB = 12
/** A mic response spanning more than this around 1 kHz is not one. */
export const MAX_RELATIVE_DB = 60
/** An imported response is thinned to at most this many points. */
export const MAX_RESPONSE_POINTS = 200
/** Pasted text. */
export const MAX_TEXT_BYTES = 2 * 1024 * 1024
/** A downloaded, uploaded or local file, and each file inside a .zip. */
export const MAX_FILE_BYTES = 20 * 1024 * 1024
/** A download gives up after this long. */
export const DOWNLOAD_DEADLINE_MS = 60_000
/** The formats a calibration or response file may come in. */
export const EQUIPMENT_FILE_EXTENSIONS = [
  '.cal',
  '.txt',
  '.frd',
  '.csv',
  '.rtf',
  '.ods',
  '.xlsx',
  '.zip',
]
/** Of those, the ones that can be pasted as text. */
export const TEXT_FILE_EXTENSIONS = ['.cal', '.txt', '.frd', '.csv', '.rtf']
