/** A preset's key in the `hostFxCatalog` texts, from its English name: "Broadcast −1 dBTP" → "broadcast-1-dbtp". */
export function presetKey(name: string): string {
  return name
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-|-$/g, '')
}
