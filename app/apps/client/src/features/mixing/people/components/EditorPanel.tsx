import type { ReactNode } from 'react'

/** One panel of an open performer or band: the profile, the saved sounds, the notes. */
export function EditorPanel({ children }: { children: ReactNode }) {
  return (
    <div className="rounded-xl border border-line bg-panel p-4">{children}</div>
  )
}
