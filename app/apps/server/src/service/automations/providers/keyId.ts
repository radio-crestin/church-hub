/** The id in an automation's key: 12 in `mixer:12`. */
export const keyId = (key: string) => key.slice(key.indexOf(':') + 1)
