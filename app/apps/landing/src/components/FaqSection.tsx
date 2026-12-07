import { Plus } from 'lucide-react'

import { usePage } from './PageContext'

/** The questions a church asks before installing: plain <details>, no script. */
export function FaqSection() {
  const { faq } = usePage().strings
  return (
    <section
      id="questions"
      aria-labelledby="questions-title"
      className="section page-x scroll-mt-16"
    >
      <div className="mx-auto grid max-w-[76rem] grid-cols-1 gap-8 lg:grid-cols-12 lg:gap-12">
        <h2 id="questions-title" className="heading-2 lg:col-span-4">
          {faq.title}
        </h2>
        <div className="faq-list lg:col-span-8">
          {faq.items.map((item) => (
            <details key={item.question} className="faq-item group">
              <summary className="faq-question focus-ring">
                {item.question}
                <Plus
                  size={18}
                  strokeWidth={1.5}
                  aria-hidden="true"
                  className="faq-icon shrink-0 text-fg-label"
                />
              </summary>
              <p className="faq-answer">{item.answer}</p>
            </details>
          ))}
        </div>
      </div>
    </section>
  )
}
