/** A miniDSP-style "Sens Factor =-1.378dB" header. */
export const SENS_FACTOR =
  /sens(?:itivity)?\s*factor\s*(?:=\s*)?([-+]?(?:\d+(?:\.\d*)?|\.\d+))/i
/** "SERNO: 7023456", "Serial number 123-45". */
export const SERIAL =
  /(?:serno|serial(?:\s*(?:number|no\.?))?)\s*(?:[:=#]\s*)?([A-Za-z0-9-]{3,})/gi
/** Any number, with sign, decimals and exponent. */
export const NUMBER = /[-+]?(?:\d+(?:\.\d*)?|\.\d+)(?:[eE][-+]?\d+)?/g
/** A line that starts like a number. */
export const ROW_START = /^[-+]?\.?\d/
/** The column header before a flattened table. */
export const HEADER = /\b(?:hz|freq(?:uency)?)\b/i
/** "0deg", "90°", "90 degree" in a file name, not after another digit. */
export const ORIENTATION = /(?<!\d)(0|90)\s*(?:deg|°|degree)/i
