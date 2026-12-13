// Church Hub's stand-in for osc-mcp's src/device/workdir.ts: the app injects its data folder.
let workdir: string | null = null

/** The folder the practice mixer keeps its scene in (`<workdir>/mock/<name>.scn`). */
export function setWorkdir(dir: string): void {
  workdir = dir
}

export function getWorkdir(): string {
  if (!workdir) throw new Error('mixer-osc: setWorkdir() was not called')
  return workdir
}
