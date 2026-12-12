import { ChevronRight, KeyRound, Monitor } from 'lucide-react'
import { useTranslation } from 'react-i18next'

import type { ShareKind } from '../types'

const ICONS = { screen: Monitor, access: KeyRound }

interface ShareKindStepProps {
  kinds: ShareKind[]
  onChoose: (kind: ShareKind) => void
}

/** The first step: share a screen live, or access to the app as a user. */
export function ShareKindStep({ kinds, onChoose }: ShareKindStepProps) {
  const { t } = useTranslation('settings')
  return (
    <ul className="flex flex-col gap-2">
      {kinds.map((kind) => {
        const Icon = ICONS[kind]
        return (
          <li key={kind}>
            <button
              type="button"
              onClick={() => onChoose(kind)}
              data-testid={`share-kind-${kind}`}
              className="flex w-full items-center gap-3 rounded-[10px] border border-line px-3 py-3 text-left transition-colors hover:bg-hover focus:outline-none focus-visible:ring-1 focus-visible:ring-inset focus-visible:ring-focus"
            >
              <Icon
                size={18}
                strokeWidth={1.5}
                className="shrink-0 self-start mt-0.5 text-fg-label"
              />
              <span className="min-w-0 flex-1">
                <span className="block text-sm font-medium text-fg">
                  {t(`sections.sharing.kinds.${kind}.title`)}
                </span>
                <span className="mt-0.5 block text-sm text-fg-hint">
                  {t(`sections.sharing.kinds.${kind}.description`)}
                </span>
              </span>
              <ChevronRight
                size={16}
                strokeWidth={1.5}
                className="shrink-0 text-fg-hint"
              />
            </button>
          </li>
        )
      })}
    </ul>
  )
}
