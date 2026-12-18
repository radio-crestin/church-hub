/** Whether bytes are an OpenDocument spreadsheet, whatever the file is called. */
export function isOdsBytes(data: Uint8Array): boolean {
  const head = new TextDecoder().decode(data.subarray(0, 200))
  return head.startsWith('PK') && head.includes('opendocument.spreadsheet')
}
