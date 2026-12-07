import { CHURCH_SCRIPT } from './churchScript'
import { CLIENT_DATA_ID, serializeClientData } from './clientData'
import { LANGUAGE_SCRIPT } from './languageScript'
import { THEME_SCRIPT } from './themeScript'
import { DownloadSection } from '../components/DownloadSection'
import { FaqSection } from '../components/FaqSection'
import { Hero } from '../components/Hero'
import { HowItWorks } from '../components/HowItWorks'
import { MoreFeatures } from '../components/MoreFeatures'
import { type PageData, PageProvider } from '../components/PageContext'
import { ServiceStory } from '../components/ServiceStory'
import { SiteFooter } from '../components/SiteFooter'
import { SiteHeader } from '../components/SiteHeader'
import { TrustSection } from '../components/TrustSection'
import { LOCALES, pageUrl, SITE_URL } from '../site'

/** The built files a page links: its stylesheet, script and fonts to preload. */
export interface PageAssets {
  css: string[]
  script: string
  preloadFonts: string[]
  ogImage: string
}

const OG_LOCALE = { ro: 'ro_RO', en: 'en_US' } as const

function Head({ page, assets }: { page: PageData; assets: PageAssets }) {
  const { locale, strings } = page
  const { meta } = strings
  const url = pageUrl(locale)
  const structuredData = {
    '@context': 'https://schema.org',
    '@type': 'SoftwareApplication',
    name: 'Church Hub',
    description: meta.description,
    url,
    applicationCategory: 'MultimediaApplication',
    operatingSystem: 'macOS, Windows, Linux',
    offers: { '@type': 'Offer', price: '0', priceCurrency: 'RON' },
    ...(page.downloads.latest && {
      softwareVersion: page.downloads.latest.version,
    }),
  }
  return (
    <head>
      <meta charSet="utf-8" />
      <meta name="viewport" content="width=device-width, initial-scale=1" />
      <title>{meta.title}</title>
      <meta name="description" content={meta.description} />
      <link rel="canonical" href={url} />
      {LOCALES.map((alternate) => (
        <link
          key={alternate}
          rel="alternate"
          hrefLang={alternate}
          href={pageUrl(alternate)}
        />
      ))}
      <link rel="alternate" hrefLang="x-default" href={pageUrl('ro')} />
      <meta name="color-scheme" content="light dark" />
      <meta
        name="theme-color"
        content="#f1f1f1"
        media="(prefers-color-scheme: light)"
      />
      <meta
        name="theme-color"
        content="#111111"
        media="(prefers-color-scheme: dark)"
      />
      <script dangerouslySetInnerHTML={{ __html: LANGUAGE_SCRIPT }} />
      <script dangerouslySetInnerHTML={{ __html: THEME_SCRIPT }} />
      <script dangerouslySetInnerHTML={{ __html: CHURCH_SCRIPT }} />
      {assets.preloadFonts.map((href) => (
        <link
          key={href}
          rel="preload"
          href={href}
          as="font"
          type="font/woff2"
          crossOrigin="anonymous"
        />
      ))}
      {assets.css.map((href) => (
        <link key={href} rel="stylesheet" href={href} />
      ))}
      <script type="module" src={assets.script} />
      <link rel="icon" href="/favicon.ico" sizes="any" />
      <link
        rel="icon"
        type="image/png"
        sizes="32x32"
        href="/favicon-32x32.png"
      />
      <link rel="apple-touch-icon" href="/apple-touch-icon.png" />
      <meta property="og:type" content="website" />
      <meta property="og:site_name" content="Church Hub" />
      <meta property="og:title" content={meta.title} />
      <meta property="og:description" content={meta.description} />
      <meta property="og:url" content={url} />
      <meta property="og:locale" content={OG_LOCALE[locale]} />
      {LOCALES.filter((other) => other !== locale).map((other) => (
        <meta
          key={other}
          property="og:locale:alternate"
          content={OG_LOCALE[other]}
        />
      ))}
      <meta property="og:image" content={`${SITE_URL}${assets.ogImage}`} />
      <meta property="og:image:width" content="1200" />
      <meta property="og:image:height" content="630" />
      <meta property="og:image:alt" content={meta.ogImageAlt} />
      <meta name="twitter:card" content="summary_large_image" />
      <script
        type="application/ld+json"
        // Our own strings; `<` escaped so no text can close the script.
        dangerouslySetInnerHTML={{
          __html: JSON.stringify(structuredData).replaceAll('<', '\\u003c'),
        }}
      />
    </head>
  )
}

/** One language's whole page, rendered to static HTML at build time. */
export function LandingDocument({
  page,
  assets,
}: {
  page: PageData
  assets: PageAssets
}) {
  return (
    <html lang={page.locale}>
      <Head page={page} assets={assets} />
      <body>
        <PageProvider value={page}>
          <SiteHeader />
          <main>
            <Hero />
            <ServiceStory />
            <MoreFeatures />
            <TrustSection />
            <HowItWorks />
            <FaqSection />
            <DownloadSection />
          </main>
          <SiteFooter />
        </PageProvider>
        <script
          type="application/json"
          id={CLIENT_DATA_ID}
          dangerouslySetInnerHTML={{
            __html: serializeClientData({
              downloads: page.downloads,
              text: {
                cta: page.strings.cta,
                systems: page.strings.systems,
                stars: page.strings.nav.stars,
              },
            }),
          }}
        />
      </body>
    </html>
  )
}
