import {
  Cloud,
  FileInput,
  Guitar,
  Languages,
  type LucideIcon,
  Music,
  Presentation,
  Printer,
  Projector,
} from 'lucide-react'

import { usePage } from './PageContext'
import type { Strings } from '../i18n/strings'

const ITEMS: [keyof Strings['more']['items'], LucideIcon][] = [
  ['screens', Projector],
  ['cloud', Cloud],
  ['translation', Languages],
  ['import', FileInput],
  ['clicker', Presentation],
  ['keys', Guitar],
  ['music', Music],
  ['export', Printer],
]

/** The rest of what the app does, as a spec sheet: hairlines, no cards. */
export function MoreFeatures() {
  const { more } = usePage().strings
  return (
    <section aria-labelledby="more-title" className="section page-x">
      <div className="mx-auto max-w-[76rem]">
        <h2 id="more-title" className="heading-2 max-w-[36rem]">
          {more.title}
        </h2>
        <ul className="more-grid mt-10 md:mt-14">
          {ITEMS.map(([key, Icon]) => (
            <li key={key} className="more-item">
              <Icon
                size={22}
                strokeWidth={1.5}
                aria-hidden="true"
                className="text-fg"
              />
              <h3 className="mt-4 text-base font-semibold text-fg">
                {more.items[key].title}
              </h3>
              <p className="mt-1.5 text-[0.9375rem] leading-relaxed text-fg-label">
                {more.items[key].body}
              </p>
            </li>
          ))}
        </ul>
      </div>
    </section>
  )
}
