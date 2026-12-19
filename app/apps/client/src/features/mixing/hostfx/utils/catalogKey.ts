/**
 * A preset's or parameter's key in the `hostFxCatalog` texts: a preset by
 * its English name ("Broadcast −1 dBTP" → "broadcast-1-dbtp"), a parameter
 * by its id with its dots made underscores ("gate.hysteresis" →
 * "gate_hysteresis"), since i18next reads a dot as a level.
 */
export const catalogKey = {
  preset: (name: string) =>
    name
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, '-')
      .replace(/^-|-$/g, ''),
  param: (id: string) => id.replaceAll('.', '_'),
}
