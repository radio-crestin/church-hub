import { rename, rm, writeFile } from 'node:fs/promises'

/** Writes `file` through `<file>.part` in the same folder, so it only ever has its name whole. */
export async function writeAtomically(
  file: string,
  data: Buffer | string,
): Promise<void> {
  const part = `${file}.part`
  try {
    await writeFile(part, data)
    await rename(part, file)
  } catch (error) {
    await rm(part, { force: true })
    throw error
  }
}
