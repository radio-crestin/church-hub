/** Recordings starting now (the sound card opening), by id: a stop meanwhile waits for the start, then stops it. */
export const startingRecordings = new Map<string, Promise<unknown>>()
