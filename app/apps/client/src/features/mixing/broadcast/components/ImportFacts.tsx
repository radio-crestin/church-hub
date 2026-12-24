import { useTranslation } from 'react-i18next'

import type { AiMixingPlan } from '../types'

/** The rest an import brings, a line each: groups, effects buses, master, profiles, rules, loudness, the sound card. */
export function ImportFacts({ plan }: { plan: AiMixingPlan }) {
  const { t } = useTranslation('mixing')
  const { brings, card, buffer } = plan
  const { groups, fx, master, profiles, rules, targetLufs } = brings
  const named = ({ name, effects }: { name: string; effects: string[] }) =>
    effects.length > 0
      ? t('broadcast.import.withEffects', { name, count: effects.length })
      : name
  const facts = [
    ['groups', groups.map(named).join(', ')],
    ['fx', fx.map(named).join(', ')],
    ['master', named(master)],
    ['profiles', profiles.join(', ')],
    ['rules', rules > 0 && t('broadcast.import.rulesCount', { count: rules })],
    ['loudness', `${targetLufs} LUFS`],
    [
      'card',
      card &&
        (card.sampleRate
          ? t('broadcast.import.cardRate', {
              card: card.next,
              khz: card.sampleRate / 1000,
            })
          : card.next),
    ],
    ['buffer', buffer && t('broadcast.import.samples', { count: buffer.next })],
  ] as const
  return (
    <dl
      className="grid grid-cols-[auto_minmax(0,1fr)] gap-x-4 gap-y-1.5 text-sm"
      data-testid="broadcast-import-facts"
    >
      {facts.map(
        ([key, value]) =>
          value && (
            <div key={key} className="contents">
              <dt className="text-fg-hint">{t(`broadcast.import.${key}`)}</dt>
              <dd className="break-words text-fg">{value}</dd>
            </div>
          ),
      )}
    </dl>
  )
}
