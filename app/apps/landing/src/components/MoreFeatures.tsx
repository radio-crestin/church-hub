import { usePage } from './PageContext'
import type { Strings } from '../i18n/strings'

/** What the church day (ServiceStory) leaves out, a church's first question first. */
const ITEMS: (keyof Strings['more']['items'])[] = [
  'import',
  'export',
  'clicker',
  'music',
  'gallery',
  'cloud',
]

/** The rest of what the app does, as a spec sheet: a name and a line each. */
export function MoreFeatures() {
  const { more } = usePage().strings
  return (
    <section aria-labelledby="more-title" className="section page-x">
      <div className="mx-auto grid max-w-[76rem] gap-10 lg:grid-cols-12 lg:gap-12">
        <h2 id="more-title" className="heading-2 lg:col-span-4">
          {more.title}
        </h2>
        <dl className="more-list lg:col-span-8">
          {ITEMS.map((key) => (
            <div key={key} className="more-row">
              <dt className="text-base font-semibold text-fg">
                {more.items[key].title}
              </dt>
              <dd className="text-[0.9375rem] leading-relaxed text-fg-label">
                {more.items[key].body}
              </dd>
            </div>
          ))}
        </dl>
      </div>
    </section>
  )
}
