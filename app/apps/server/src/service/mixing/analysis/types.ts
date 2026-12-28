/** Whether agents may install Python and Rust on this PC (Settings › Mixing › Listening and analysis); nothing installs until a person allows it. */
export interface AnalysisSettings {
  allowed: boolean
  /** Once allowed: install Python by itself (now, and at start when missing or its library list changed). */
  autoInstall: boolean
}

export type EnvStatus = 'missing' | 'installing' | 'ready' | 'failed'

export interface Library {
  name: string
  use: string
}

/** libraries.json: the Python version and the libraries agents get. */
export interface LibraryList {
  python: string
  core: Library[]
  extras: Library[]
}

export interface PythonState {
  status: EnvStatus
  /** The venv's interpreter, once it exists. */
  python?: string
  /** Its site-packages, where the `.pth` puts the church_hub package on the path. */
  purelib?: string
  /** Installed package → version. */
  versions: Record<string, string>
  /** Extras and added libraries that would not install (a core library failing fails the install). */
  failed: string[]
  error?: string
  /** Of libraries.json and constraints.txt: a change installs again. */
  listHash?: string
  updatedAt: string
}

/** A library an agent added (python_install): installed again after every reinstall. */
export interface AddedPackage {
  /** As pip takes it: "madmom", "essentia==2.1b6". */
  spec: string
  /** What it is for, in the agent's words. */
  use: string
  addedAt: string
}

export interface RustState {
  status: EnvStatus
  /** `rustc --version` once ready. */
  version?: string
  error?: string
  updatedAt: string
}

export type WorkspaceKind = 'mixer' | 'room'

export interface Workspace {
  kind: WorkspaceKind
  id: string
  name: string
  dir: string
}

export interface HistoryEntry {
  name: string
  dir: string
  /** From the folder name ("2026-10-23 1530 vocal-eq"), else its modification time. */
  at: string
  files: string[]
}
