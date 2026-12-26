/** A request's body kept aside for a heavy job: a file, or its text in the browser. */
export interface KeptBody {
  path?: string
  text?: string
}
