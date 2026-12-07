import { Cloud, Languages } from 'lucide-react'
import type { ReactNode } from 'react'

import { usePage } from './PageContext'
import { Screenshot } from './Screenshot'

function Note({
  icon,
  title,
  body,
}: {
  icon: ReactNode
  title: string
  body: string
}) {
  return (
    <div>
      <h3 className="flex items-center gap-2 text-base font-semibold text-fg">
        {icon}
        {title}
      </h3>
      <p className="body-text mt-2">{body}</p>
    </div>
  )
}

/** What reaches past the projector: the live stream, phones, cloud, translation. */
export function BeyondTheProjector() {
  const { features } = usePage().strings
  return (
    <section aria-labelledby="feature-live" className="page-x pb-24 md:pb-32">
      <div className="mx-auto grid max-w-[75rem] gap-16 md:grid-cols-12 md:gap-12">
        <div className="flex flex-col gap-10 md:col-span-7">
          <div>
            <h3 id="feature-live" className="heading-3">
              {features.live.title}
            </h3>
            <p className="body-text mt-3">{features.live.body}</p>
          </div>
          <figure className="shot">
            <Screenshot
              name="livestream"
              alt={features.live.alt}
              sizes="(min-width: 1248px) 684px, (min-width: 768px) 56vw, calc(100vw - 32px)"
            />
          </figure>
          <div className="grid gap-8 sm:grid-cols-2">
            <Note
              icon={
                <Cloud
                  size={18}
                  strokeWidth={1.5}
                  className="text-fg-label"
                  aria-hidden="true"
                />
              }
              title={features.cloud.title}
              body={features.cloud.body}
            />
            <Note
              icon={
                <Languages
                  size={18}
                  strokeWidth={1.5}
                  className="text-fg-label"
                  aria-hidden="true"
                />
              }
              title={features.translation.title}
              body={features.translation.body}
            />
          </div>
        </div>
        <div className="md:col-span-5">
          <h3 className="heading-3">{features.phones.title}</h3>
          <p className="body-text mt-3">{features.phones.body}</p>
          <figure className="shot-phone mt-8">
            <Screenshot
              name="phone-songs"
              alt={features.phones.alt}
              sizes="300px"
            />
          </figure>
        </div>
      </div>
    </section>
  )
}
