import { useTranslation } from 'react-i18next'

import { ToggleChip } from './ToggleChip'
import { usePerformerNames } from '../../stage/hooks/usePerformerNames'
import { useToggleMember } from '../hooks/useToggleMember'
import type { Band } from '../types'

interface BandMembersProps {
  band: Band
  bands: Band[]
  canEdit: boolean
}

/** Who sings and plays in a band: every performer as a chip, the members filled grey; a tap adds or takes one out. */
export function BandMembers({ band, bands, canEdit }: BandMembersProps) {
  const { t } = useTranslation('mixing')
  const performers = usePerformerNames()
  const members = useToggleMember(band, bands)

  return (
    <section className="flex flex-col gap-2" data-testid="mixing-band-members">
      <h3 className="text-sm font-medium text-fg">
        {t('people.band.members')}
        <span className="ml-1.5 text-xs font-normal tabular-nums text-fg-hint">
          {band.memberIds.length}
        </span>
      </h3>
      {performers === undefined ? (
        <p className="text-xs text-fg-hint">{t('people.loading')}</p>
      ) : performers.length === 0 ? (
        <p className="text-xs text-fg-hint">{t('people.band.noPeople')}</p>
      ) : (
        <div className="flex flex-wrap gap-1.5">
          {performers.map((p) => (
            <ToggleChip
              key={p.id}
              on={band.memberIds.includes(p.id)}
              disabled={!canEdit || members.isPending}
              onToggle={() => members.toggle(p.id)}
              testId={`mixing-band-member-${p.id}`}
            >
              {p.name}
            </ToggleChip>
          ))}
        </div>
      )}
      <p className="text-xs text-fg-hint">{t('people.band.membersHint')}</p>
      {members.error && (
        <p className="text-sm text-fg" role="alert">
          {members.error.message}
        </p>
      )}
    </section>
  )
}
