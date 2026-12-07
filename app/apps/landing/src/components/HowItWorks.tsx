import { usePage } from './PageContext'

/** Install, bring the songs, present, connect: the steps, in order. */
export function HowItWorks() {
  const { howItWorks } = usePage().strings
  return (
    <section
      id="get-started"
      aria-labelledby="get-started-title"
      className="page-x scroll-mt-4 pb-24 md:pb-32"
    >
      <div className="mx-auto max-w-[75rem] border-t border-line pt-12">
        <h2 id="get-started-title" className="heading-2">
          {howItWorks.title}
        </h2>
        <ol className="mt-10 grid gap-10 sm:grid-cols-2 lg:grid-cols-4 lg:gap-8">
          {howItWorks.steps.map((step, index) => (
            <li key={step.title}>
              <span className="keycap keycap-step" aria-hidden="true">
                {index + 1}
              </span>
              <h3 className="mt-4 text-base font-semibold text-fg">
                {step.title}
              </h3>
              <p className="body-text mt-2">{step.body}</p>
            </li>
          ))}
        </ol>
      </div>
    </section>
  )
}
