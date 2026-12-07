import { Code, HandHeart, Lock, type LucideIcon, WifiOff } from 'lucide-react'

import { GitHubMark } from './GitHubMark'
import { usePage } from './PageContext'
import { fill } from '../i18n/fill'
import { GITHUB_REPO, GITHUB_URL, RELEASES_URL } from '../site'

/** In the order of trust.points: free, offline, private, open. */
const POINT_ICONS: LucideIcon[] = [HandHeart, WifiOff, Lock, Code]

function RepoCard() {
  const { strings, downloads } = usePage()
  const { trust, download } = strings
  const latest = downloads.latest
  return (
    <div className="repo-card">
      <div className="flex items-center gap-3">
        <GitHubMark size={28} />
        <p className="font-mono text-[0.9375rem] text-fg">{GITHUB_REPO}</p>
      </div>
      <p className="mt-4 text-[0.9375rem] leading-relaxed text-fg-label">
        {trust.repo.description}
      </p>
      <p className="mt-4 flex flex-wrap items-center gap-x-4 gap-y-2 text-sm text-fg-hint">
        {latest && (
          <span
            className="tabular-nums"
            data-release-line
            data-template={trust.repo.latest}
          >
            {fill(trust.repo.latest, { version: latest.version })}
          </span>
        )}
        <a href={RELEASES_URL} className="text-link focus-ring">
          {download.allReleases}
        </a>
      </p>
      <a
        href={GITHUB_URL}
        className="github-button github-button-large focus-ring mt-8 w-full justify-center"
      >
        <GitHubMark size={20} />
        {trust.repo.cta}
      </a>
    </div>
  )
}

/** Free, offline, private, open: why a church can rely on it. */
export function TrustSection() {
  const { trust } = usePage().strings
  return (
    <section aria-labelledby="trust-title" className="section page-x">
      <div className="mx-auto grid max-w-[76rem] grid-cols-1 gap-12 lg:grid-cols-12">
        <div className="lg:col-span-7">
          <h2 id="trust-title" className="heading-2">
            {trust.title}
          </h2>
          <p className="body-text mt-4">{trust.body}</p>
          <ul className="mt-10 grid gap-x-10 gap-y-8 sm:grid-cols-2">
            {trust.points.map((point, index) => {
              const Icon = POINT_ICONS[index] ?? Code
              return (
                <li key={point.title}>
                  <Icon
                    size={22}
                    strokeWidth={1.5}
                    aria-hidden="true"
                    className="text-fg"
                  />
                  <h3 className="mt-3 text-base font-semibold text-fg">
                    {point.title}
                  </h3>
                  <p className="mt-1.5 text-[0.9375rem] leading-relaxed text-fg-label">
                    {point.body}
                  </p>
                </li>
              )
            })}
          </ul>
        </div>
        <div className="lg:col-span-5 lg:pt-2">
          <RepoCard />
        </div>
      </div>
    </section>
  )
}
