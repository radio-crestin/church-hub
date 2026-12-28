import type { LucideIcon } from 'lucide-react'
import {
  BookOpen,
  Cable,
  CalendarDays,
  Clapperboard,
  Cloud,
  CloudUpload,
  DownloadCloud,
  Headphones,
  Info,
  Keyboard,
  Link2,
  Monitor,
  Music,
  Palette,
  PanelLeft,
  Radio,
  ScrollText,
  ShieldCheck,
  Sliders,
  SlidersHorizontal,
  Smartphone,
  SwatchBook,
  Tv,
  User,
  Users,
  Video,
  Webhook,
  Wifi,
  Wrench,
  Youtube,
} from 'lucide-react'

import { isWebApp } from '~/config'
import {
  hasChurchPc,
  hasPcMedia,
} from '~/features/app-runtime/service/appRuntime'
import { BIBLE_SETTINGS_SUBPAGES } from '~/features/bible/components/settings-pages/bibleSettingsSubpages'
import { DEVELOPER_SETTINGS_SUBPAGES } from '~/features/developer-tools/components/developerSettingsSubpages'
import { useHlsSettingsStatus } from '~/features/livestream/hls'
import {
  useOBSSettingsStatus,
  useScenesSettingsStatus,
  useStreamSourceSettingsStatus,
  useYouTubeSettingsStatus,
} from '~/features/livestream/hooks/useSettingsStatus'
import { MIXING_SETTINGS_SUBPAGES } from '~/features/mixing/components/settings-pages/mixingSettingsSubpages'
import { SONGS_SETTINGS_SUBPAGES } from '~/features/songs/components/settings-pages/songsSettingsSubpages'
import type { Permission } from '~/features/users/types'

/**
 * Runtime context fed to each item's visibility predicate so the sidebar,
 * the index redirect, and per-route guards all share one source of truth.
 */
export interface SettingsVisibilityContext {
  hasPermission: (permission: Permission) => boolean
  isMobile: boolean
  isLocalhost: boolean
  /** A phone or a tablet: no keys to press, so no keyboard shortcuts. */
  isTouchScreen: boolean
}

export type SettingsStatusTone = 'ok' | 'busy' | 'off' | 'error'

/** The state of what a subpage sets up, e.g. "Connected", with a dot's tone. */
export interface SettingsStatus {
  tone: SettingsStatusTone
  label: string
}

/**
 * A setting the search finds: its visible label's `namespace:key`, with its
 * `searchWordsKey` (as on an item) when people also look for it by other words.
 */
export type SearchableSetting =
  | string
  | { labelKey: string; searchWordsKey: string }

/**
 * A page under a settings item, with its own URL below the item's (e.g.
 * `/settings/livestream/youtube`). The sidebar lists an item's subpages under
 * it while it or one of them is open; the item's own page is their overview
 * (`SettingsOverview`); a subpage leads back to it (`SettingsLayout`) and
 * renders inside `SettingsSubpage`. Its route sits in the item's route folder,
 * guarded by the item's visibility.
 */
export interface SettingsSubpageDef {
  id: string
  /** `namespace:key` i18n key of its name. */
  labelKey: string
  /** `namespace:key` i18n key of one line on what it holds, on the overview. */
  descriptionKey?: string
  /** As on an item: `namespace:key` i18n key of more words it is found by. */
  searchWordsKey?: string
  /**
   * `namespace:key` i18n key of the group it is listed in on the overview, one
   * after the other; an item with a few pages has none.
   */
  groupKey?: string
  icon?: LucideIcon
  /** TanStack `to`, below the parent item's. */
  to: string
  /**
   * A hook giving the state of what it sets up, shown beside its name; none
   * while it is not known yet.
   */
  useStatus?: () => SettingsStatus | undefined
  /** As on an item: the settings on it, for the search. */
  settings?: SearchableSetting[]
  /** As on an item: shown only to whom it returns true for. */
  visible?: (ctx: SettingsVisibilityContext) => boolean
  /** As on an item: the web app hides it. */
  desktopOnly?: boolean
  /** As on an item: the web app hides it while the PC is off. */
  pcOnly?: boolean
  /** As on an item: the demo shows it all the same. */
  inDemo?: boolean
}

export interface SettingsNavItemDef {
  id: string
  /** i18n key in the `settings` namespace. */
  labelKey: string
  icon: LucideIcon
  /** TanStack `to` — must match a leaf route file path exactly. */
  to: string
  /**
   * Opens it for someone who has this and may not see Settings: they get this
   * item alone.
   */
  opensWith?: Permission
  /** Defaults to always-visible when omitted. */
  visible?: (ctx: SettingsVisibilityContext) => boolean
  /**
   * Settings of the church PC's own machine (its files, network, installs,
   * MIDI devices): the web app hides them, even connected to the PC.
   */
  desktopOnly?: boolean
  /**
   * Settings of what runs on the church PC (OBS): the web app shows them
   * connected to the PC, and hides them while the PC is off.
   */
  pcOnly?: boolean
  /** With `pcOnly`: the demo simulates it, so it shows it too. */
  inDemo?: boolean
  /**
   * Words people also look for it by that aren't in its label (a name it had
   * before), as a `namespace:key` i18n key: for the settings search only.
   */
  searchWordsKey?: string
  /**
   * The settings shown on this page, as `namespace:key` i18n keys of their
   * visible labels: what the settings search finds and highlights.
   */
  settings?: SearchableSetting[]
  /** Pages under this one; its own page is then their overview. */
  subpages?: SettingsSubpageDef[]
}

export interface SettingsNavGroupDef {
  id: string
  labelKey: string
  items: SettingsNavItemDef[]
}

const canSeeMixer = (ctx: SettingsVisibilityContext) =>
  ctx.hasPermission('mixing.view')

const canEdit = (ctx: SettingsVisibilityContext) =>
  ctx.hasPermission('settings.edit')

/**
 * The full settings navigation tree. Groups render as accordion headers; items
 * render as leaf links. Each item maps 1:1 to a nested route under /settings.
 */
export const SETTINGS_GROUPS: SettingsNavGroupDef[] = [
  {
    id: 'general',
    labelKey: 'nav.groups.general',
    items: [
      {
        id: 'appearance',
        labelKey: 'sections.appearance.title',
        icon: Palette,
        to: '/settings/appearance',
        settings: [
          'settings:sections.language.title',
          'settings:sections.theme.title',
        ],
      },
      {
        id: 'connection',
        labelKey: 'sections.apiUrl.title',
        icon: Wifi,
        to: '/settings/connection',
        visible: (ctx) => ctx.isMobile && canEdit(ctx),
        settings: ['settings:sections.apiUrl.label'],
      },
      {
        id: 'phones',
        labelKey: 'sections.phones.title',
        icon: Smartphone,
        to: '/settings/phones',
        desktopOnly: true,
        // The computer shows the code; a phone in the app connects itself.
        visible: (ctx) => !ctx.isMobile && ctx.hasPermission('users.view'),
        settings: ['settings:sections.phones.account'],
      },
      {
        id: 'sidebar',
        labelKey: 'nav.items.sidebar',
        icon: PanelLeft,
        to: '/settings/sidebar',
        visible: canEdit,
        settings: ['settings:sections.sidebar.title'],
      },
    ],
  },
  {
    id: 'account',
    labelKey: 'nav.groups.account',
    items: [
      {
        id: 'cloud',
        labelKey: 'sections.churchHubCloud.title',
        icon: Cloud,
        to: '/settings/cloud',
        // Set up on the church computer; on the web app, its details.
        visible: (ctx) => isWebApp || (ctx.isLocalhost && canEdit(ctx)),
        settings: [
          'settings:sections.cloudDetails.title',
          'settings:sections.churchHubCloud.picker.label',
          'settings:sections.churchHubCloud.benefits.title',
          'settings:sections.churchHubCloud.syncTitle',
          'settings:sections.churchHubCloud.backupsTitle',
          'settings:sections.backup.cloud.list.title',
          'settings:sections.cloudSync.recover.title',
        ],
      },
      {
        id: 'profile',
        labelKey: 'nav.items.profile',
        icon: User,
        to: '/settings/profile',
        settings: ['users:profile.permissions'],
      },
      {
        id: 'users',
        labelKey: 'nav.items.users',
        icon: Users,
        to: '/settings/users',
        visible: (ctx) => ctx.hasPermission('users.view'),
        settings: ['settings:sections.users.title'],
      },
    ],
  },
  {
    id: 'content',
    labelKey: 'nav.groups.content',
    items: [
      {
        id: 'songs',
        labelKey: 'nav.items.songs',
        icon: Music,
        to: '/settings/songs',
        visible: canEdit,
        subpages: SONGS_SETTINGS_SUBPAGES,
      },
      {
        id: 'bible',
        labelKey: 'nav.items.bible',
        icon: BookOpen,
        to: '/settings/bible',
        visible: canEdit,
        subpages: BIBLE_SETTINGS_SUBPAGES,
      },
      {
        id: 'presentations',
        labelKey: 'nav.items.presentations',
        icon: CalendarDays,
        to: '/settings/presentations',
        visible: canEdit,
        settings: [
          'schedules:settings.sungMarks.label',
          {
            labelKey: 'countdown:settings.label',
            searchWordsKey: 'countdown:settings.searchWords',
          },
        ],
      },
      {
        id: 'music',
        labelKey: 'nav.items.music',
        icon: Headphones,
        to: '/settings/music',
        // The church computer's player.
        pcOnly: true,
        visible: (ctx) => ctx.hasPermission('music.use'),
        searchWordsKey: 'music:settings.searchWords',
        settings: [
          'music:settings.stopFade',
          'music:settings.zeroAfterStop',
          'music:player.startAtZeroVolume',
          'music:settings.syncWindows',
        ],
      },
    ],
  },
  {
    id: 'presentation',
    labelKey: 'nav.groups.presentation',
    items: [
      {
        id: 'screens',
        labelKey: 'sections.screens.title',
        icon: Monitor,
        to: '/settings/screens',
        visible: canEdit,
        settings: [
          'settings:sections.screens.groups.theme',
          'settings:sections.screens.idle.clock.label',
          'settings:sections.screens.closeOnEscape.label',
          'settings:sections.screens.openOnStartup.label',
          'presentation:screens.monitor.label',
          'settings:sections.screens.showChords.label',
          'settings:sections.screens.followsPresentation.label',
          'settings:sections.screens.previewScreen.label',
          'settings:sections.screens.fullscreen.label',
          'settings:sections.screens.alwaysOnTop.label',
        ],
      },
      {
        id: 'shared-links',
        labelKey: 'sections.sharing.page.title',
        icon: Link2,
        to: '/settings/shared-links',
        // The church PC's: it holds the links and the screens they show.
        desktopOnly: true,
        visible: (ctx) =>
          ctx.hasPermission('displays.edit') || ctx.hasPermission('users.edit'),
        settings: [
          'settings:sections.sharing.page.screens',
          'settings:sections.sharing.page.access',
        ],
      },
      {
        id: 'themes',
        labelKey: 'sections.themes.title',
        icon: SwatchBook,
        to: '/settings/themes',
        visible: canEdit,
        settings: ['presentation:templates.page.title'],
      },
      {
        id: 'kiosk',
        labelKey: 'sections.kiosk.title',
        icon: Tv,
        to: '/settings/kiosk',
        visible: canEdit,
        settings: [
          'settings:sections.kiosk.enable.label',
          'settings:sections.kiosk.startupPage.label',
        ],
      },
      {
        id: 'livestream',
        labelKey: 'nav.items.livestream',
        icon: Radio,
        to: '/settings/livestream',
        pcOnly: true,
        // Who mixes lines the cameras up with the sound, without the rest.
        opensWith: 'mixing.view',
        visible: (ctx) => canEdit(ctx) || canSeeMixer(ctx),
        subpages: [
          {
            id: 'source',
            visible: canEdit,
            labelKey: 'livestream:settingsPages.rail.source',
            descriptionKey: 'livestream:settingsPages.overview.source',
            icon: Cable,
            to: '/settings/livestream/source',
            useStatus: useStreamSourceSettingsStatus,
            settings: [
              'livestream:sourceSettings.source.title',
              'livestream:sourceSettings.relay.title',
              'livestream:sourceSettings.camera.title',
            ],
          },
          {
            id: 'youtube',
            visible: canEdit,
            labelKey: 'livestream:settingsPages.rail.youtube',
            descriptionKey: 'livestream:settingsPages.overview.youtube',
            icon: Youtube,
            to: '/settings/livestream/youtube',
            useStatus: useYouTubeSettingsStatus,
            settings: [
              'livestream:youtubeSettings.account.title',
              'livestream:youtubeSettings.template.title',
              'livestream:youtubeSettings.details.title',
              'livestream:youtubeSettings.audience.title',
              'livestream:youtubeSettings.stream.title',
              'livestream:youtubeSettings.extras.title',
              'livestream:youtubeSettings.chat.title',
            ],
          },
          {
            id: 'obs',
            visible: canEdit,
            labelKey: 'livestream:settingsPages.rail.obs',
            descriptionKey: 'livestream:settingsPages.overview.obs',
            icon: Monitor,
            to: '/settings/livestream/obs',
            useStatus: useOBSSettingsStatus,
            settings: [
              'livestream:obsSettings.connection.title',
              'livestream:obsSettings.access.title',
              'livestream:obsSettings.steps.title',
              'livestream:obsSettings.sound.title',
            ],
          },
          {
            id: 'scenes',
            visible: canEdit,
            labelKey: 'livestream:settingsPages.rail.scenes',
            descriptionKey: 'livestream:settingsPages.overview.scenes',
            icon: Clapperboard,
            to: '/settings/livestream/scenes',
            useStatus: useScenesSettingsStatus,
            settings: ['livestream:scenes.title'],
          },
          {
            id: 'cameras',
            labelKey: 'livestream:settingsPages.rail.cameras',
            descriptionKey: 'livestream:settingsPages.overview.cameras',
            icon: Video,
            to: '/settings/livestream/cameras',
            visible: canSeeMixer,
            settings: ['mixing:cameras.title'],
          },
          {
            id: 'hls',
            visible: canEdit,
            labelKey: 'livestream:settingsPages.rail.hls',
            descriptionKey: 'livestream:settingsPages.overview.hls',
            icon: CloudUpload,
            to: '/settings/livestream/hls',
            useStatus: useHlsSettingsStatus,
            settings: [
              'livestream:hls.storage.title',
              'livestream:hls.lastStream.title',
            ],
          },
        ],
      },
      {
        // The church PC's server sends them.
        id: 'webhooks',
        labelKey: 'nav.items.webhooks',
        icon: Webhook,
        to: '/settings/webhooks',
        pcOnly: true,
        visible: canEdit,
        settings: ['settings:sections.webhooks.signature'],
      },
    ],
  },
  {
    id: 'sound',
    labelKey: 'nav.groups.sound',
    items: [
      {
        // The church PC's mixer and the agents on it.
        id: 'mixing',
        labelKey: 'nav.items.mixing',
        searchWordsKey: 'settings:nav.searchWords.mixing',
        icon: SlidersHorizontal,
        to: '/settings/mixing',
        pcOnly: true,
        inDemo: true,
        // Who mixes sets it up too, without the app's other settings.
        opensWith: 'mixing.view',
        visible: canSeeMixer,
        subpages: MIXING_SETTINGS_SUBPAGES,
      },
    ],
  },
  {
    id: 'controls',
    labelKey: 'nav.groups.controls',
    items: [
      {
        id: 'shortcuts',
        labelKey: 'nav.items.shortcuts',
        icon: Keyboard,
        to: '/settings/shortcuts',
        visible: (ctx) => !ctx.isTouchScreen && canEdit(ctx),
        settings: [
          'settings:sections.shortcuts.actions.showSlide.label',
          'settings:sections.shortcuts.actions.nextSlide.label',
          'settings:sections.shortcuts.actions.prevSlide.label',
          'settings:sections.shortcuts.actions.startLive.label',
          'settings:sections.shortcuts.actions.stopLive.label',
          'settings:sections.sidebarItem.shortcuts.switchTitle',
          'settings:sections.sidebarItem.shortcuts.focusSearchTitle',
        ],
      },
      {
        id: 'midi',
        labelKey: 'sections.midi.title',
        icon: Sliders,
        to: '/settings/midi',
        desktopOnly: true,
        visible: canEdit,
        settings: [
          'settings:sections.shortcuts.midi.inputDevice',
          'settings:sections.shortcuts.midi.outputDevice',
        ],
      },
    ],
  },
  {
    id: 'advanced',
    labelKey: 'nav.groups.advanced',
    items: [
      {
        id: 'logs',
        labelKey: 'nav.items.logs',
        icon: ScrollText,
        to: '/settings/logs',
        desktopOnly: true,
        visible: (ctx) => ctx.hasPermission('logs.view'),
        settings: [
          'settings:sections.logs.title',
          'settings:sections.logs.clear.card.title',
        ],
      },
      {
        id: 'backup',
        labelKey: 'nav.items.backup',
        icon: CloudUpload,
        to: '/settings/backup',
        desktopOnly: true,
        visible: (ctx) => ctx.isLocalhost && canEdit(ctx),
        settings: [
          'settings:sections.backup.title',
          'settings:sections.backup.local.title',
          'settings:sections.backup.auto.title',
          'settings:sections.backup.retention.title',
          'settings:sections.sync.title',
          'settings:sections.sync.toggle.title',
        ],
      },
      {
        id: 'developer',
        labelKey: 'nav.items.developer',
        icon: Wrench,
        to: '/settings/developer',
        visible: canEdit,
        subpages: DEVELOPER_SETTINGS_SUBPAGES,
      },
      {
        // Downloading and installing a new version is driven by the sidecar,
        // so this is only meaningful on the machine running it.
        id: 'updates',
        labelKey: 'nav.items.updates',
        icon: DownloadCloud,
        to: '/settings/updates',
        desktopOnly: true,
        visible: (ctx) => ctx.isLocalhost && canEdit(ctx),
        settings: ['settings:sections.updates.title'],
      },
      {
        id: 'privacy',
        labelKey: 'nav.items.privacy',
        icon: ShieldCheck,
        to: '/settings/privacy',
      },
      {
        id: 'about',
        labelKey: 'sections.about.title',
        icon: Info,
        to: '/settings/about',
        settings: ['settings:sections.about.currentVersion'],
      },
    ],
  },
]

/** Whether an item or a subpage is shown to the user `ctx` describes. */
export function isItemVisible(
  item: Pick<
    SettingsNavItemDef,
    'visible' | 'desktopOnly' | 'pcOnly' | 'inDemo'
  >,
  ctx: SettingsVisibilityContext,
): boolean {
  if (isWebApp && item.desktopOnly) return false
  if (item.pcOnly && !(item.inDemo ? hasPcMedia() : hasChurchPc())) return false
  return item.visible ? item.visible(ctx) : true
}

/**
 * What `pathname`, a page of Settings, takes to open: `settings.view`, or, for
 * someone without it, what opens its item alone (`opensWith`).
 */
export function settingsPagePermission(
  pathname: string,
  ctx: SettingsVisibilityContext,
): Permission {
  if (ctx.hasPermission('settings.view')) return 'settings.view'
  const item =
    findItemForPath(pathname) ??
    SETTINGS_GROUPS.flatMap((group) => group.items).find((candidate) =>
      isItemOpenTo(candidate, ctx),
    )
  return item?.opensWith ?? 'settings.view'
}

/** Whether the user may open `item`: with Settings, or by what opens it alone. */
export function isItemOpenTo(
  item: SettingsNavItemDef,
  ctx: SettingsVisibilityContext,
): boolean {
  const isAllowed =
    ctx.hasPermission('settings.view') ||
    (!!item.opensWith && ctx.hasPermission(item.opensWith))
  return isAllowed && isItemVisible(item, ctx)
}

/** The subpages of `item` the user may open. */
export function getVisibleSubpages(
  item: SettingsNavItemDef,
  ctx: SettingsVisibilityContext,
): SettingsSubpageDef[] {
  return (item.subpages ?? []).filter((subpage) => isItemVisible(subpage, ctx))
}

/**
 * Groups (with their items and subpages) the user is allowed to see, empty
 * groups dropped.
 */
export function getVisibleGroups(ctx: SettingsVisibilityContext) {
  return SETTINGS_GROUPS.map((group) => ({
    ...group,
    items: group.items
      .filter((item) => isItemOpenTo(item, ctx))
      .map((item) =>
        item.subpages
          ? { ...item, subpages: getVisibleSubpages(item, ctx) }
          : item,
      ),
  })).filter((group) => group.items.length > 0)
}

/** First permission-visible leaf — used by the /settings index redirect. */
export function getFirstVisibleLeaf(ctx: SettingsVisibilityContext): string {
  for (const group of SETTINGS_GROUPS) {
    for (const item of group.items) {
      if (isItemOpenTo(item, ctx)) return item.to
    }
  }
  // About is always visible, so this is a guaranteed fallback.
  return '/settings/about'
}

/** Whether `pathname` is `to` or a page below it. */
export function isAtOrBelow(pathname: string, to: string): boolean {
  return pathname === to || pathname.startsWith(`${to}/`)
}

/** The item whose page, or one of its subpages, `pathname` is. */
export function findItemForPath(
  pathname: string,
): SettingsNavItemDef | undefined {
  for (const group of SETTINGS_GROUPS) {
    const item = group.items.find((candidate) =>
      isAtOrBelow(pathname, candidate.to),
    )
    if (item) return item
  }
  return undefined
}

/** The subpage of `item` that `pathname` is, or sits in. */
export function findSubpageForPath(
  item: SettingsNavItemDef,
  pathname: string,
): SettingsSubpageDef | undefined {
  return item.subpages?.find((subpage) => isAtOrBelow(pathname, subpage.to))
}

/**
 * Whether `pathname` is a settings page the user is currently allowed to see.
 * Used to validate a remembered section before redirecting to it (permissions
 * may have changed since it was stored).
 */
export function isVisibleLeafPath(
  pathname: string,
  ctx: SettingsVisibilityContext,
): boolean {
  const item = findItemForPath(pathname)
  if (!item || !isItemOpenTo(item, ctx)) return false
  const subpage = findSubpageForPath(item, pathname)
  return !subpage || isItemVisible(subpage, ctx)
}

/**
 * Where a page below a settings item leads back to: the closest page above it
 * (a subpage's overview, or the subpage a deeper page sits in). None for an
 * item's own page.
 */
export function findParentPage(
  pathname: string,
): { to: string; labelKey: string } | undefined {
  const item = findItemForPath(pathname)
  if (!item || item.to === pathname) return undefined
  const subpage = item.subpages?.find(
    (candidate) =>
      candidate.to !== pathname && isAtOrBelow(pathname, candidate.to),
  )
  return subpage ?? { to: item.to, labelKey: `settings:${item.labelKey}` }
}

/** The `namespace:key` i18n key of the settings page `pathname` is, if any. */
export function settingsPageLabelKey(pathname: string): string | undefined {
  const item = findItemForPath(pathname)
  if (!item) return undefined
  return (
    findSubpageForPath(item, pathname)?.labelKey ?? `settings:${item.labelKey}`
  )
}

/** Look up a single item by id (used by the per-route guard). */
export function findItemById(id: string): SettingsNavItemDef | undefined {
  for (const group of SETTINGS_GROUPS) {
    const item = group.items.find((candidate) => candidate.id === id)
    if (item) return item
  }
  return undefined
}
