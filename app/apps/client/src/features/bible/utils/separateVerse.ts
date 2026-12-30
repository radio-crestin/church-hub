/** "Ioan 3 16" as it is written in full: "Ioan 3:16". */
export const separateVerse = (reference: string) =>
  reference.replace(/(\d+)\s+(\d+)/g, '$1:$2')
