/** Letters Romanian writes that Portuguese, the language whose ã it shares, never does. */
const ROMANIAN = /[ăĂîÎșțȘȚşţŞŢ]/
/** Letters Romanian never writes: Portuguese ç õ ê ô, Turkish ğ ı, Vietnamese ơ ư đ. */
const FOREIGN = /[çÇõÕêÊôÔğĞıơƠưƯđĐ]/

/** Whether a text is Romanian, as its letters tell. */
export function isRomanianText(text: string): boolean {
  return ROMANIAN.test(text) && !FOREIGN.test(text)
}
