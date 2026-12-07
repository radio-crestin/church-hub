import { ChevronDown } from 'lucide-react'

import { usePage } from './PageContext'

/** The questions a church asks before installing: plain <details>, no script. */
export function FaqSection() {
  const { faq } = usePage().strings
  return (
    <section
      id="questions"
      aria-labelledby="questions-title"
      className="page-x scroll-mt-4 pb-24 md:pb-32"
    >
      <div className="mx-auto grid max-w-[75rem] gap-8 md:grid-cols-12 md:gap-12">
        <h2 id="questions-title" className="heading-2 md:col-span-5">
          {faq.title}
        </h2>
        <div className="panel divide-y divide-line overflow-hidden md:col-span-7">
          {faq.items.map((item) => (
            <details key={item.question} className="faq-item group">
              <summary className="faq-question focus-ring">
                {item.question}
                <ChevronDown
                  size={16}
                  strokeWidth={1.5}
                  aria-hidden="true"
                  className="shrink-0 text-fg-label transition-transform group-open:rotate-180"
                />
              </summary>
              <p className="body-text px-5 pb-5">{item.answer}</p>
            </details>
          ))}
        </div>
      </div>
    </section>
  )
}
