import { usePage } from './PageContext'

/** Install, bring the songs, present, connect: the steps, in order. */
export function HowItWorks() {
  const { howItWorks } = usePage().strings
  return (
    <section
      id="get-started"
      aria-labelledby="get-started-title"
      className="section page-x scroll-mt-16"
    >
      <div className="mx-auto max-w-[76rem]">
        <h2 id="get-started-title" className="heading-2">
          {howItWorks.title}
        </h2>
        <ol className="steps mt-10 md:mt-14">
          {howItWorks.steps.map((step, index) => (
            <li key={step.title} className="step">
              <span className="step-number tabular-nums" aria-hidden="true">
                {index + 1}
              </span>
              <h3 className="mt-5 text-lg font-semibold text-fg">
                {step.title}
              </h3>
              <p className="mt-2 text-[0.9375rem] leading-relaxed text-fg-label">
                {step.body}
              </p>
            </li>
          ))}
        </ol>
      </div>
    </section>
  )
}
