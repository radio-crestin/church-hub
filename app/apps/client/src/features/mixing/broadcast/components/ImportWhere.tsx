import { useTranslation } from 'react-i18next'

const FILES = ['broadcast.json', 'audio-engine.json']

/** Where AI Mixing keeps its setup on each system: what a person looks for on the computer that has it. */
const FOLDERS = [
  { system: 'Windows', folder: '%APPDATA%\\io.bringes.ai-mixing' },
  {
    system: 'macOS',
    folder: '~/Library/Application Support/io.bringes.ai-mixing',
  },
  { system: 'Linux', folder: '~/.config/io.bringes.ai-mixing' },
]

/** AI Mixing isn't on this computer: which files to bring from the one that has it, and where they are there. */
export function ImportWhere({ looked }: { looked: string[] }) {
  const { t } = useTranslation('mixing')
  return (
    <div
      className="flex flex-col gap-4 text-sm"
      data-testid="broadcast-import-missing"
    >
      <p className="font-medium text-fg" data-tooltip={looked.join('\n')}>
        {t('broadcast.import.notFound')}
      </p>
      <div className="flex flex-col gap-1.5">
        <p className="text-fg-label">{t('broadcast.import.bringFiles')}</p>
        <ul className="flex flex-wrap gap-2">
          {FILES.map((name) => (
            <li key={name}>
              <code className="rounded-md bg-field px-2 py-1 text-xs text-fg">
                {name}
              </code>
            </li>
          ))}
        </ul>
      </div>
      <div className="flex flex-col gap-1.5">
        <p className="text-fg-label">{t('broadcast.import.folders')}</p>
        <dl className="grid grid-cols-[auto_1fr] gap-x-4 gap-y-1.5">
          {FOLDERS.map(({ system, folder }) => (
            <div key={system} className="contents">
              <dt className="text-fg-hint">{system}</dt>
              <dd className="select-text break-all text-fg">{folder}</dd>
            </div>
          ))}
        </dl>
      </div>
    </div>
  )
}
