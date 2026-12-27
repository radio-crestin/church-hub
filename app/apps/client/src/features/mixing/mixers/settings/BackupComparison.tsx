import { ComparePanel } from '../../components/changes/ComparePanel'
import { useMixComparison } from '../../hooks/useMixComparison'

/** Under a mixer's backups: what the one picked to compare differs in, and Restore. */
export function BackupComparison() {
  const { comparison, compare } = useMixComparison()
  if (!comparison) return null
  return (
    <div className="mt-4 border-t border-line pt-4">
      <ComparePanel comparison={comparison} onClose={() => compare(null)} />
    </div>
  )
}
