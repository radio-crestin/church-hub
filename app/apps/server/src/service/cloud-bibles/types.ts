/** A Bible translation as the church's index in the cloud lists it. */
export interface CloudBible {
  /** Its row on the church PC: the other devices give it the same, so a page's address holds on each. */
  id: number
  name: string
  abbreviation: string
  language: string
  /** sha256 of its gzipped file (buildBibleFile), which is at `bibles/<hash>`. */
  hash: string
  /** The gzipped file's bytes. */
  size: number
}
