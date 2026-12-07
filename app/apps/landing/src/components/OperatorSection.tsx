import { usePage } from './PageContext'
import { Screenshot } from './Screenshot'

/**
 * The other screen: what the operator sees while the church sees the chorus
 * above. Its red-outlined verse is the slide on the stage.
 */
export function OperatorSection() {
  const { operator } = usePage().strings
  return (
    <section
      id="features"
      aria-labelledby="operator-title"
      className="page-x scroll-mt-4 pb-24 md:pb-32"
    >
      <div className="mx-auto max-w-[75rem]">
        <div className="grid gap-4 pb-8 md:grid-cols-2 md:gap-12 md:pb-10">
          <h2 id="operator-title" className="heading-2">
            {operator.title}
          </h2>
          <p className="body-text md:pt-1">{operator.body}</p>
        </div>
        <figure className="shot">
          <Screenshot
            name="songs-view"
            alt={operator.alt}
            sizes="(min-width: 1248px) 1200px, calc(100vw - 32px)"
          />
        </figure>
      </div>
    </section>
  )
}
