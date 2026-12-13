import {
  BookOpen,
  Church,
  CircleHelp,
  FileMusic,
  Languages,
  type LucideIcon,
  Monitor,
  Presentation,
  Radio,
  Rocket,
  Smartphone,
  Tag,
} from 'lucide-react'

import type { Strings } from '../../i18n/strings'
import { GITHUB_URL, RELEASES_URL, SIGN_IN_URL } from '../../site'
import { GitHubMark } from '../GitHubMark'

type Nav = Strings['nav']

export interface NavEntry {
  href: string
  title: string
  body: string
  Icon: LucideIcon | typeof GitHubMark
}

export interface NavGroup {
  id: 'product' | 'resources'
  label: string
  entries: NavEntry[]
}

/** The header's two dropdowns, also the mobile menu's two groups. */
export function navGroups(nav: Nav): NavGroup[] {
  const product = nav.productItems
  const resources = nav.resourceItems
  return [
    {
      id: 'product',
      label: nav.product,
      entries: [
        { href: '#story-songs', ...product.songs, Icon: FileMusic },
        { href: '#story-bible', ...product.bible, Icon: BookOpen },
        { href: '#story-programs', ...product.programs, Icon: Presentation },
        { href: '#story-live', ...product.live, Icon: Radio },
        { href: '#story-phones', ...product.phones, Icon: Smartphone },
        { href: '#story-stage', ...product.stage, Icon: Monitor },
        { href: '#story-translation', ...product.translation, Icon: Languages },
        { href: SIGN_IN_URL, ...product.church, Icon: Church },
      ],
    },
    {
      id: 'resources',
      label: nav.resources,
      entries: [
        { href: '#get-started', ...resources.start, Icon: Rocket },
        { href: '#questions', ...resources.faq, Icon: CircleHelp },
        { href: RELEASES_URL, ...resources.releases, Icon: Tag },
        { href: GITHUB_URL, ...resources.github, Icon: GitHubMark },
      ],
    },
  ]
}
