import { useTranslation } from 'react-i18next'

export interface Alignment {
  speakerName: string
  referenceName: string
  delayMs: number
}

/** How much later each speaker should play to arrive with its reference at the main listening spot. */
interface AlignmentListProps {
  items: Alignment[]
  /** Why the delays can't be trusted yet, in the person's language; empty when they can. */
  unreliableBecause: string[]
}

export function AlignmentList({
  items,
  unreliableBecause,
}: AlignmentListProps) {
  const { t } = useTranslation('mixing')
  return (
    <section className="flex flex-col gap-2" data-testid="room-alignment">
      <h3 className="text-sm font-semibold text-fg">
        {t('rooms.acoustics.alignment')}
      </h3>
      <ul className="flex flex-col gap-1 text-sm">
        {items.map((item) => (
          <li key={item.speakerName} className="tabular-nums text-fg-body">
            {item.speakerName} → {item.referenceName}{' '}
            <span className="font-semibold text-fg">
              {t('rooms.acoustics.delay', {
                ms: `${item.delayMs >= 0 ? '+' : ''}${item.delayMs.toFixed(1)}`,
              })}
            </span>
          </li>
        ))}
      </ul>
      {unreliableBecause.length > 0 && (
        <p
          className="text-xs text-fg-hint"
          data-testid="room-alignment-unreliable"
        >
          {t('rooms.acoustics.unreliable', {
            why: unreliableBecause.join('; '),
          })}
        </p>
      )}
    </section>
  )
}
