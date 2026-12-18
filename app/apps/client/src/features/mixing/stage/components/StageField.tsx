import type { ReactNode } from 'react'

import { Label } from '~/ui/label'

interface StageFieldProps {
  id: string
  label: string
  hint?: string
  children: ReactNode
}

/** One labelled field of a stage editor. */
export function StageField({ id, label, hint, children }: StageFieldProps) {
  return (
    <div className="flex flex-col gap-1.5">
      <Label htmlFor={id}>{label}</Label>
      {children}
      {hint && <p className="text-xs text-fg-hint">{hint}</p>}
    </div>
  )
}
