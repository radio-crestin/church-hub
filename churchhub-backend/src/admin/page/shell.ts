import { icon, type IconName } from './icons'

/** The panel's sections, in the sidebar's order: `#<name>` opens `section-<name>`, titled nav.<name>. */
export const NAV: { name: string; icon: IconName }[] = [
  { name: 'overview', icon: 'overview' },
  { name: 'churches', icon: 'churches' },
  { name: 'libraries', icon: 'libraries' },
  { name: 'curation', icon: 'curation' },
  { name: 'storage', icon: 'storage' },
  { name: 'feedback', icon: 'feedback' },
  { name: 'backups', icon: 'backups' },
  { name: 'audit', icon: 'audit' },
]

const brand = `<span class="mark">${icon('book')}</span><span>Church Hub</span><span class="hint" data-t="page.admin"></span>`

const navLinks = NAV.map(
  (item) =>
    `<li><a class="nav-item" href="#${item.name}" data-section="${item.name}">${icon(item.icon)}<span data-t="nav.${item.name}"></span></a></li>`
).join('')

/** The other language's name, in that language (the panel reloads in it). */
const languageSwitch = (className: string, iconMarkup = '') =>
  `<button type="button" class="${className}" data-language-switch data-t-title="language.switchLabel">${iconMarkup}<span data-t="language.switchTo"></span></button>`

/** Before the session is known, and when signed out: the sign-in (and why the last one was refused). */
const gates = `
<div class="gate" id="booting"><p class="hint" role="status" data-t="signIn.checking"></p></div>
<main class="gate" id="signedOut" hidden>
  <div class="panel">
    <div class="brand">${brand}</div>
    <h1 data-t="signIn.heading"></h1>
    <p class="intro" data-t="signIn.intro"></p>
    <p class="note" id="signInRefused" role="alert" data-t="signIn.refused" hidden></p>
    <a class="btn primary" href="admin/sign-in" data-t="signIn.google"></a>
    ${languageSwitch('text-link')}
  </div>
</main>`

/** The signed-in panel: the sidebar, the header and the sections. */
export const shellMarkup = (sections: string) => `${gates}
<div class="shell" id="app" hidden>
  <nav class="sidebar" id="sidebar" data-t-aria-label="nav.label">
    <div class="brand">${brand}<button type="button" class="btn icon close-nav" id="closeNav" data-t-aria-label="nav.close">${icon('close')}</button></div>
    <ul class="nav">${navLinks}</ul>
    <div class="nav-foot">
      ${languageSwitch('nav-item', icon('language'))}
      <a class="nav-item" id="openWebApp" href="#" target="_blank" rel="noopener" hidden>${icon('external')}<span data-t="nav.openWebApp"></span></a>
      <button type="button" class="nav-item" id="signOut">${icon('signOut')}<span data-t="nav.signOut"></span></button>
    </div>
  </nav>
  <div class="backdrop" id="backdrop" hidden></div>
  <div class="main">
    <header class="topbar">
      <button type="button" class="btn icon menu-btn" id="menuButton" data-t-aria-label="nav.open" aria-controls="sidebar" aria-expanded="false">${icon('menu')}</button>
      <div class="title-block"><h1 id="sectionTitle" tabindex="-1" data-t="nav.overview"></h1><span class="who" id="adminEmail"></span></div>
    </header>
    <main class="content">${sections}</main>
  </div>
</div>`

/**
 * Hash routing (#overview … #audit; the browser's back and forward work),
 * the phone's navigation drawer, sign-out, the language switch and the
 * boot: the panel's session, else one refresh through the web app's
 * session, else the sign-in (#refused: Google's account was refused).
 * Each section's script registers SECTIONS[name] = { show }; the page calls
 * boot() once they all have.
 */
export const shellScript = `
const SECTIONS = {}
const phone = matchMedia('(max-width: 899px)')

function showSignedOut() {
  csrf = ''
  closeDrawer(false)
  $('booting').hidden = true; $('app').hidden = true; $('signedOut').hidden = false
  document.title = t('page.signInTitle')
}

function openDrawer() {
  document.body.classList.add('drawer-open'); $('backdrop').hidden = false
  document.querySelector('.main').inert = true
  $('menuButton').setAttribute('aria-expanded', 'true')
  $('sidebar').querySelector('[aria-current=page]')?.focus()
}
function closeDrawer(returnFocus = true) {
  if (!document.body.classList.contains('drawer-open')) return
  document.body.classList.remove('drawer-open'); $('backdrop').hidden = true
  document.querySelector('.main').inert = false
  $('menuButton').setAttribute('aria-expanded', 'false')
  if (returnFocus) $('menuButton').focus()
}

const sectionName = () => SECTIONS[location.hash.slice(1)] ? location.hash.slice(1) : 'overview'

function showSection() {
  const name = sectionName()
  let title = ''
  for (const link of document.querySelectorAll('[data-section]')) {
    const current = link.dataset.section === name
    if (current) { link.setAttribute('aria-current', 'page'); title = link.textContent } else link.removeAttribute('aria-current')
  }
  for (const key of Object.keys(SECTIONS)) $('section-' + key).hidden = key !== name
  $('sectionTitle').textContent = title
  document.title = t('page.sectionTitle', { section: title })
  SECTIONS[name].show()
}

$('menuButton').onclick = openDrawer
$('closeNav').onclick = () => closeDrawer()
$('backdrop').onclick = () => closeDrawer()
document.addEventListener('keydown', (event) => { if (event.key === 'Escape') closeDrawer() })
phone.addEventListener('change', () => closeDrawer(false))
for (const link of document.querySelectorAll('[data-section]')) {
  link.addEventListener('click', () => {
    if (!document.body.classList.contains('drawer-open')) return
    closeDrawer(false); $('sectionTitle').focus()
  })
}
window.addEventListener('hashchange', showSection)
for (const languageButton of document.querySelectorAll('[data-language-switch]')) {
  languageButton.querySelector('span').lang = LANG === 'ro' ? 'en' : 'ro'
  languageButton.onclick = switchLanguage
}
$('signOut').onclick = async () => {
  await api('/sign-out', { method: 'POST', body: '{}' }).catch(() => {})
  showSignedOut()
}

async function boot() {
  translatePage()
  if (location.hash === '#refused') {
    $('signInRefused').hidden = false
    history.replaceState(null, '', location.pathname + location.search)
    return showSignedOut()
  }
  try { await loadSession() } catch {
    if (!(await refreshSession())) return showSignedOut()
    try { await loadSession() } catch { return showSignedOut() }
  }
  $('booting').hidden = true; $('signedOut').hidden = true; $('app').hidden = false
  showSection()
}
`
