import { Check } from 'lucide-react'

import { DownloadCta } from './DownloadCta'
import { GitHubButton } from './GitHubButton'
import { HeroStage } from './HeroStage'
import { usePage } from './PageContext'

/** What Church Hub is, the download for this computer, and the app at work. */
export function Hero() {
  const { hero } = usePage().strings
  return (
    <section aria-labelledby="hero-title" className="page-x pt-10 md:pt-16">
      <div className="mx-auto grid max-w-[76rem] grid-cols-1 gap-x-12 lg:grid-cols-12">
        <h1 id="hero-title" className="display lg:col-span-10">
          {hero.title}
        </h1>
        <div className="mt-6 lg:col-span-8 lg:mt-8">
          <p className="lead">{hero.subtitle}</p>
          <div className="mt-8 md:mt-10">
            <DownloadCta>
              <GitHubButton size="large" />
            </DownloadCta>
          </div>
          <ul className="hero-facts">
            {hero.facts.map((fact) => (
              <li key={fact} className="flex items-center gap-3">
                <span className="fact-check" aria-hidden="true">
                  <Check size={14} strokeWidth={2.5} />
                </span>
                {fact}
              </li>
            ))}
          </ul>
        </div>
      </div>
      <HeroStage />
    </section>
  )
}
