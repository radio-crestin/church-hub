import type { Page } from '@playwright/test'

import type { Language } from './types'
import type { WebPageSection } from '../../../server/src/service/web-pages/types'
import { FakeWebPageApp } from '../../e2e/helpers/fake-web-page-app'

/** A made-up church camp's website, on an address that can't exist. */
const SITES = {
  en: {
    address: 'camp.test/2027',
    title: 'Summer camp 2027',
    dates: '12 to 18 July · by the lake',
    programTitle: 'What we do',
    program: ['Morning worship', 'Bible study', 'Hikes', 'Campfire songs'],
    signUp: 'Sign up',
    name: 'Your name',
    send: 'Send',
  },
  ro: {
    address: 'tabara.test/2027',
    title: 'Tabăra de vară 2027',
    dates: '12–18 iulie · lângă lac',
    programTitle: 'Ce facem',
    program: ['Închinare', 'Studiu biblic', 'Drumeții', 'Foc de tabără'],
    signUp: 'Înscrie-te',
    name: 'Numele tău',
    send: 'Trimite',
  },
} satisfies Record<Language, object>

const SIZE = { width: 1920, height: 1080 }

function html(language: Language) {
  const site = SITES[language]
  return `<!doctype html><html lang="${language}"><title>${site.title}</title><style>
*{box-sizing:border-box;margin:0}
body{font:32px/1.4 Inter,system-ui,sans-serif;color:#1d2b26;background:#f6f3ea}
header{height:860px;padding:250px 140px 0;color:#fff;background:#24594b}
h1{font-size:128px;line-height:1.05}
header p{margin-top:28px;font-size:46px}
section{padding:90px 140px}
h2{font-size:64px;margin-bottom:44px}
ul{display:grid;grid-template-columns:repeat(4,1fr);gap:28px;padding:0;list-style:none}
li{padding:70px 32px;border-radius:20px;background:#e3ddca;font-size:38px;font-weight:600}
/* Scrolled to its end, the field is in the middle, where the hand clicks. */
#sign-up{position:relative;height:1080px;padding-top:484px}
#sign-up h2{position:absolute;top:350px}
form{display:flex;gap:24px}
input{flex:1;padding:28px;border:3px solid #24594b;border-radius:16px;font:inherit;font-size:40px;background:#fff}
button{padding:28px 56px;border:0;border-radius:16px;background:#c4552d;color:#fff;font:inherit;font-size:40px;font-weight:600}
</style>
<header><h1>${site.title}</h1><p>${site.dates}</p></header>
<section><h2>${site.programTitle}</h2><ul>${site.program.map((what) => `<li>${what}</li>`).join('')}</ul></section>
<section id="sign-up"><h2>${site.signUp}</h2><form><input placeholder="${site.name}"><button type="button">${site.send}</button></form></section>`
}

/** Google as far as a clip needs it: nothing of its own look, only what is searched. */
function searchHtml(language: Language, words: string | null) {
  const site = SITES[language]
  const { host } = new URL(`https://${site.address}`)
  const results = words
    ? `<a onclick="goTo('https://${site.address}')"><small>${host}</small><b>${site.title}</b><span>${site.dates}</span></a>`
    : ''
  return `<!doctype html><html lang="${language}"><title>${words ?? 'Google'}</title><style>
*{box-sizing:border-box;margin:0}
body{padding:110px 160px;font:34px/1.4 Inter,system-ui,sans-serif;color:#202124;background:#fff}
p{height:100px;padding:24px 44px;border:2px solid #c9ccd1;border-radius:50px}
/* Its middle is where the hand clicks: on the page's own middle. */
a{display:flex;flex-direction:column;gap:12px;margin-top:210px;cursor:pointer}
small{font-size:28px;color:#5f6368}
b{font-size:60px;font-weight:500;color:#1a4fb4}
</style><p>${words ?? ''}</p>${results}`
}

/** The made-up internet: Google, and the camp's website at every other address. */
function pageAt(address: string, language: Language) {
  const { host, searchParams } = new URL(address)
  return host === 'www.google.com'
    ? searchHtml(language, searchParams.get('q'))
    : html(language)
}

/**
 * The camp's website, and a Google that finds it, held by a stand-in for the
 * desktop app: it is a real page of its own, which goes where it is sent, does
 * what the operator does on the preview, and is pictured whole and by its section.
 */
export async function openCampSite(filmed: Page, language: Language) {
  const site = await filmed.context().browser()!.newPage({ viewport: SIZE })
  await site.route('**', (route) =>
    route.fulfill({
      contentType: 'text/html; charset=utf-8',
      body: pageAt(route.request().url(), language),
    }),
  )
  const app = new FakeWebPageApp()
  app.title = SITES[language].title
  app.loadsAtOnce = false
  let section: WebPageSection | null = null
  // A page pictured just as it goes elsewhere may never be: one, then the other.
  let going: Promise<unknown> = Promise.resolve()
  let drawing: Promise<unknown> = Promise.resolve()
  const goTo = (url: string) => {
    going = drawing.then(() => site.goto(url))
    return going
  }
  const picture = async () => {
    app.picture = await site.screenshot({ type: 'jpeg', quality: 80 })
    app.sectionPicture =
      section &&
      (await site.screenshot({
        type: 'jpeg',
        quality: 90,
        clip: {
          x: section.x * SIZE.width,
          y: section.y * SIZE.height,
          width: section.width * SIZE.width,
          height: section.height * SIZE.height,
        },
      }))
  }
  const draw = async () => {
    await going
    drawing = picture()
    await drawing
  }
  await site.exposeFunction('goTo', (url: string) => void goTo(url))
  await goTo(`https://${SITES[language].address}`)
  await draw()
  // Pictured again and again, beside what is done in it: neither waits.
  let isOpen = true
  const pictured = (async () => {
    while (isOpen) await draw()
  })()

  // One after the other, in the order they were done.
  let last: Promise<unknown> = Promise.resolve()
  const inTurn = (work: () => Promise<unknown>) => {
    last = last.then(work)
  }
  app.onInput = (input) => {
    if ('x' in input)
      inTurn(() => site.mouse.move(input.x * SIZE.width, input.y * SIZE.height))
    if (input.kind === 'down') inTurn(() => site.mouse.down())
    if (input.kind === 'up') inTurn(() => site.mouse.up())
    if (input.kind === 'wheel')
      inTurn(() => site.mouse.wheel(input.dx, input.dy))
    if (input.kind === 'text')
      inTurn(() => site.keyboard.insertText(input.text))
  }
  let page = ''
  app.onCommand = (command) => {
    if (command.type === 'open') page = command.page
    if (command.type === 'open' || command.type === 'navigate')
      inTurn(() => goTo(command.url))
    if (command.type === 'section') section = command.section
  }
  site.on('load', async () => {
    const title = await site.title()
    app.report({ page, url: site.url(), title, loaded: true })
  })
  await app.link(new URL(filmed.url()).origin)
  return {
    address: SITES[language].address,
    title: SITES[language].title,
    close: async () => {
      app.unlink()
      isOpen = false
      await Promise.all([last, pictured])
      await site.close()
    },
  }
}
