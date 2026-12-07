import { icon, type IconName } from './icons'

/** The panel's sections, in the sidebar's order: `#<name>` opens `section-<name>`. */
export const NAV: { name: string; title: string; icon: IconName }[] = [
  { name: 'overview', title: 'Overview', icon: 'overview' },
  { name: 'churches', title: 'Churches', icon: 'churches' },
  { name: 'libraries', title: 'Shared libraries', icon: 'libraries' },
  { name: 'curation', title: 'Library curation', icon: 'curation' },
  { name: 'backups', title: 'Cloud backup accounts', icon: 'backups' },
  { name: 'audit', title: 'Audit log', icon: 'audit' },
]

const brand = `<span class="mark">${icon('book')}</span><span>Church Hub</span><span class="hint">Admin</span>`

const navLinks = NAV.map(
  (item) =>
    `<li><a class="nav-item" href="#${item.name}" data-section="${item.name}">${icon(item.icon)}<span>${item.title}</span></a></li>`
).join('')

/** Before the session is known, and when signed out: the sign-in. */
const gates = `
<div class="gate" id="booting"><p class="hint" role="status">Checking your session…</p></div>
<main class="gate" id="signedOut" hidden>
  <div class="panel">
    <div class="brand">${brand}</div>
    <h1>Sign in to the admin panel</h1>
    <p class="intro">Only allowlisted Google accounts can use it.</p>
    <a class="btn primary" href="admin/sign-in">Sign in with Google</a>
  </div>
</main>`

/** The signed-in panel: the sidebar, the header and the sections. */
export const shellMarkup = (sections: string) => `${gates}
<div class="shell" id="app" hidden>
  <nav class="sidebar" id="sidebar" aria-label="Admin sections">
    <div class="brand">${brand}<button type="button" class="btn icon close-nav" id="closeNav" aria-label="Close navigation">${icon('close')}</button></div>
    <ul class="nav">${navLinks}</ul>
    <div class="nav-foot">
      <a class="nav-item" id="openWebApp" href="#" target="_blank" rel="noopener" hidden>${icon('external')}<span>Open web app</span></a>
      <button type="button" class="nav-item" id="signOut">${icon('signOut')}<span>Sign out</span></button>
    </div>
  </nav>
  <div class="backdrop" id="backdrop" hidden></div>
  <div class="main">
    <header class="topbar">
      <button type="button" class="btn icon menu-btn" id="menuButton" aria-label="Open navigation" aria-controls="sidebar" aria-expanded="false">${icon('menu')}</button>
      <div class="title-block"><h1 id="sectionTitle" tabindex="-1">Overview</h1><span class="who" id="adminEmail"></span></div>
    </header>
    <main class="content">${sections}</main>
  </div>
</div>`

/**
 * Hash routing (#overview … #audit; the browser's back and forward work),
 * the phone's navigation drawer, sign-out and the boot: the panel's
 * session, else one refresh through the web app's session, else the sign-in.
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
  document.title = 'Sign in · Church Hub admin'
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
  document.title = title + ' · Church Hub admin'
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
$('signOut').onclick = async () => {
  await api('/sign-out', { method: 'POST', body: '{}' }).catch(() => {})
  showSignedOut()
}

async function boot() {
  try { await loadSession() } catch {
    if (!(await refreshSession())) return showSignedOut()
    try { await loadSession() } catch { return showSignedOut() }
  }
  $('booting').hidden = true; $('signedOut').hidden = true; $('app').hidden = false
  showSection()
}
`
