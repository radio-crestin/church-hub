/** Whether what is typed can only be a web address: "church.org", "https://…". */
export function isWebAddress(typed: string): boolean {
  const text = typed.trim()
  if (/\s/.test(text)) return false
  if (/^https?:\/\/[^/]/i.test(text)) return true
  // A device of the church's network, by its number.
  if (/^(\d{1,3}\.){3}\d{1,3}(:\d+)?(\/.*)?$/.test(text)) return true
  return /^([\p{L}\p{N}-]+\.)+\p{L}{2,}(:\d+)?([/?#].*)?$/iu.test(text)
}
