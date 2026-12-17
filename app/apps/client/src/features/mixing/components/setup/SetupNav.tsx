import { useTranslation } from 'react-i18next'

import { SETUP_SECTIONS, type SetupSection } from './setupSections'

interface SetupNavProps {
  value: SetupSection
  onChange: (section: SetupSection) => void
}

/** Setup's sections: a list on the left on a computer, a row of chips that scrolls on a phone. */
export function SetupNav({ value, onChange }: SetupNavProps) {
  const { t } = useTranslation('mixing')
  return (
    <nav
      aria-label={t('setup.sections.label')}
      className="-mx-1 flex shrink-0 gap-1 overflow-x-auto px-1 pb-1 [scrollbar-width:none] md:mx-0 md:w-48 md:flex-col md:overflow-visible md:px-0"
    >
      {SETUP_SECTIONS.map(({ key, icon: Icon }) => {
        const current = key === value
        return (
          <button
            key={key}
            type="button"
            aria-current={current ? 'page' : undefined}
            onClick={() => onChange(key)}
            data-testid={`mixing-setup-section-${key}`}
            className={`flex h-11 shrink-0 items-center gap-2 rounded-lg px-3 text-sm font-medium transition-colors focus:outline-none focus-visible:ring-1 focus-visible:ring-focus md:h-9 ${
              current
                ? 'bg-selected text-fg'
                : 'text-fg-label hover:bg-hover hover:text-fg max-md:bg-field'
            }`}
          >
            <Icon aria-hidden="true" strokeWidth={1.5} className="h-4 w-4" />
            {t(`setup.sections.${key}`)}
          </button>
        )
      })}
    </nav>
  )
}
