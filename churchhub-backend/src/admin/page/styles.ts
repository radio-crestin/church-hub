import { pageTokens as tokens } from '../../pageStyles/pageTokens'

const base = `
*{box-sizing:border-box}
html{-webkit-text-size-adjust:100%}
body{margin:0;min-height:100vh;background:var(--app);color:var(--body);font:14px/20px Inter,system-ui,-apple-system,"Segoe UI",Roboto,sans-serif;-webkit-font-smoothing:antialiased}
h1,h2,h3{margin:0;color:var(--fg);font-weight:600}
h1{font-size:18px;line-height:28px}
h2{font-size:16px;line-height:24px}
h3{font-size:14px;line-height:20px}
p{margin:0}
a{color:inherit}
[hidden]{display:none!important}
::selection{background:color-mix(in srgb,var(--primary) 28%,transparent)}
*{scrollbar-width:thin;scrollbar-color:var(--scrollbar) transparent}
::-webkit-scrollbar{width:10px;height:10px}
::-webkit-scrollbar-thumb{background:var(--scrollbar);border:3px solid transparent;border-radius:8px;background-clip:padding-box}
::-webkit-scrollbar-thumb:hover{background-color:var(--scrollbar-hover)}
:focus-visible{outline:2px solid var(--focus);outline-offset:2px}
svg.i{width:18px;height:18px;flex:none;fill:none;stroke:currentColor;stroke-width:1.5;stroke-linecap:round;stroke-linejoin:round}
.hint{color:var(--hint);font-size:12px;line-height:16px}
.mono{font-family:ui-monospace,SFMono-Regular,Menlo,Consolas,monospace;font-size:12px;line-height:16px;overflow-wrap:anywhere}
.num{text-align:right;font-variant-numeric:tabular-nums}
.sr-only{position:absolute;width:1px;height:1px;overflow:hidden;clip-path:inset(50%);white-space:nowrap}
`

const controls = `
button,input,select{font:inherit;color:inherit}
.btn{display:inline-flex;align-items:center;justify-content:center;gap:6px;height:32px;padding:0 12px;border:0;border-radius:8px;background:var(--field);color:var(--fg);cursor:pointer;text-decoration:none;white-space:nowrap}
.btn:hover{background:var(--selected)}
.btn.primary{background:var(--primary);color:var(--on-primary)}
.btn.primary:hover{background:var(--primary-hover)}
.btn.outline{background:transparent;box-shadow:inset 0 0 0 1px var(--line-strong)}
.btn.outline:hover{background:var(--hover)}
.btn.icon{width:32px;padding:0}
.btn:disabled{opacity:.5;cursor:not-allowed}
.btn:disabled:hover{background:var(--field)}
.btn.outline:disabled:hover{background:transparent}
input,select{height:32px;padding:0 10px;border:0;border-radius:10px;background:var(--field);color:var(--fg);min-width:0}
input::placeholder{color:var(--hint);opacity:1}
input[type=search]::-webkit-search-cancel-button{-webkit-appearance:none;appearance:none}
input:focus,select:focus{outline:none;box-shadow:inset 0 0 0 1px var(--focus)}
.search{position:relative;display:flex;align-items:center;flex:1;min-width:0;max-width:420px}
.search svg{position:absolute;left:10px;width:16px;height:16px;color:var(--hint);pointer-events:none}
.search input{width:100%;padding-left:34px}
.field{display:grid;gap:4px}
.field>span{color:var(--label);font-size:12px;line-height:16px}
.field-inline{display:inline-flex;align-items:center;gap:8px;cursor:pointer}
input[type=checkbox]{width:16px;height:16px;min-height:0;padding:0;accent-color:var(--primary)}
.narrow{width:96px}
.segmented{display:inline-flex;justify-self:start;gap:4px;padding:4px;border-radius:10px;background:var(--panel);box-shadow:inset 0 0 0 1px var(--line)}
.segmented button{height:28px;padding:0 12px;border:0;border-radius:8px;background:transparent;color:var(--label);cursor:pointer}
.segmented button:hover{color:var(--fg)}
.segmented button[aria-pressed=true]{background:var(--selected);color:var(--fg);font-weight:500}
`

const shell = `
.shell{display:grid;grid-template-columns:248px minmax(0,1fr);min-height:100vh}
.sidebar{position:sticky;top:0;height:100vh;display:flex;flex-direction:column;gap:8px;padding:12px 8px;background:var(--panel);border-right:1px solid var(--line);overflow-y:auto}
.brand{display:flex;align-items:center;gap:8px;height:40px;padding:0 8px;color:var(--fg);font-weight:600}
.brand .hint{font-size:14px;line-height:20px;font-weight:400}
.mark{display:grid;place-items:center;width:24px;height:24px;border-radius:6px;background:var(--primary);color:var(--on-primary)}
.mark svg.i{width:15px;height:15px;stroke-width:2}
.close-nav{display:none;margin-left:auto}
.nav{list-style:none;margin:0;padding:0;display:grid;gap:2px}
.nav-item{display:flex;align-items:center;gap:10px;width:100%;height:36px;padding:0 10px;border:0;border-radius:8px;background:none;color:var(--label);font:inherit;text-align:left;text-decoration:none;cursor:pointer}
.nav-item:hover{background:var(--hover);color:var(--fg)}
.nav-item[aria-current=page]{background:var(--selected);color:var(--fg);font-weight:500}
.nav-foot{display:grid;gap:2px;margin-top:auto;padding-top:8px;border-top:1px solid var(--line)}
.main{display:flex;flex-direction:column;min-width:0}
.topbar{position:sticky;top:0;z-index:5;display:flex;align-items:center;gap:12px;height:56px;padding:0 16px;background:var(--app);border-bottom:1px solid var(--line)}
.title-block{display:flex;align-items:center;justify-content:space-between;gap:12px;flex:1;min-width:0}
.topbar h1{min-width:0;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}
.topbar h1:focus{outline:none}
.who{max-width:40%;min-width:0;overflow:hidden;text-overflow:ellipsis;white-space:nowrap;color:var(--hint)}
.menu-btn{display:none;background:transparent}
.content{display:grid;gap:12px;width:100%;max-width:1440px;padding:16px}
.section{display:grid;gap:12px;min-width:0}
.backdrop{position:fixed;inset:0;z-index:15;background:var(--scrim)}
.gate{display:grid;place-items:center;min-height:100vh;padding:16px}
.gate .panel{display:grid;gap:12px;width:100%;max-width:380px;padding:24px}
.gate .brand{padding:0;height:auto}
.gate .btn{justify-self:start}
`

const panels = `
.panel{min-width:0;background:var(--panel);border:1px solid var(--line);border-radius:12px;padding:12px}
.panel-head{display:flex;align-items:center;justify-content:space-between;gap:12px;flex-wrap:wrap;margin-bottom:8px}
.toolbar{display:flex;align-items:center;gap:8px;flex-wrap:wrap;margin-bottom:8px}
.toolbar .hint{margin-left:auto}
.intro{color:var(--label);margin-bottom:8px;max-width:72ch}
.text-link{color:var(--label);font-size:12px;line-height:16px;text-underline-offset:3px}
.text-link:hover{color:var(--fg)}
button.text-link{justify-self:start;padding:0;border:0;background:none;text-decoration:underline;cursor:pointer}
.split{display:grid;gap:12px;align-items:start;min-width:0}
.detail{display:grid;gap:12px;align-content:start;scroll-margin-top:68px}
.detail h2{overflow-wrap:anywhere}
.facts{display:grid;grid-template-columns:auto minmax(0,1fr);gap:6px 12px;margin:0}
.facts dt{color:var(--hint)}
.facts dd{margin:0;color:var(--body);font-variant-numeric:tabular-nums;overflow-wrap:anywhere}
.actions{display:flex;align-items:center;gap:8px;flex-wrap:wrap}
.message{color:var(--label)}
.detail .message:not(:empty){margin-top:4px}
.list-foot{display:flex;align-items:center;gap:8px;flex-wrap:wrap;padding-top:8px}
.list-foot .hint{flex:1}
.stats{display:grid;grid-template-columns:repeat(5,minmax(0,1fr));gap:1px;background:var(--line);border:1px solid var(--line);border-radius:12px;overflow:hidden}
.stat{display:grid;gap:2px;align-content:space-between;padding:12px 16px;background:var(--panel);color:inherit;text-decoration:none}
.stat:hover{background:var(--hover)}
.stat:focus-visible{outline-offset:-2px}
.stat-label{color:var(--label)}
.stat-value{color:var(--fg);font-size:18px;line-height:28px;font-weight:600;font-variant-numeric:tabular-nums}
@media (min-width:1200px){
  .split{grid-template-columns:minmax(0,1fr) 380px}
  .detail{position:sticky;top:68px;max-height:calc(100vh - 80px);overflow-y:auto}
}
@media (max-width:1199px){.detail.is-empty{display:none}}
`

const tables = `
.table-wrap{overflow-x:auto;min-width:0}
table.data{width:100%;border-collapse:collapse}
.data th{padding:8px;border-bottom:1px solid var(--line);color:var(--hint);font-size:12px;line-height:16px;font-weight:500;text-align:left;white-space:nowrap}
.data th.num{text-align:right}
.data td{padding:8px;border-bottom:1px solid var(--line);vertical-align:middle}
.data tbody tr:last-child td{border-bottom:0}
.sub{display:block;color:var(--hint);font-size:12px;line-height:16px;overflow-wrap:anywhere}
.data .nowrap{white-space:nowrap}
.data .change{min-width:200px;max-width:360px}
.phone-only{display:none!important}
.row-title{display:block;color:var(--fg);font-weight:500;overflow-wrap:anywhere}
.scroll-list{max-height:240px;overflow-y:auto}
tr.openable{cursor:pointer}
tr.openable:hover{background:var(--hover)}
tr.openable.selected{background:var(--selected)}
.row-link{padding:0;border:0;background:none;color:var(--fg);font:inherit;font-weight:500;text-align:left;cursor:pointer;overflow-wrap:anywhere}
.row-link:focus-visible{outline-offset:4px;border-radius:4px}
td.state{padding:32px 8px;color:var(--hint);text-align:center}
td.state .btn{margin-top:8px}
.skeleton{display:block;width:72%;height:10px;border-radius:5px;background:var(--field)}
td:first-child .skeleton{width:88%}
.bar{height:6px;margin-top:6px;min-width:96px;border-radius:3px;background:var(--field);overflow:hidden}
.bar>span{display:block;height:100%;background:var(--label)}
.status{display:inline-flex;align-items:center;gap:6px;white-space:nowrap}
.dot{width:6px;height:6px;border-radius:50%;background:var(--ok)}
.dot.off{background:var(--hint)}
`

const curation = `
.note{padding:8px 10px;border-radius:8px;background:var(--field);color:var(--label);white-space:pre-line}
.lyrics{max-height:280px;overflow:auto;padding:8px 10px;border:1px solid var(--line);border-radius:8px}
.lyrics p{margin:0 0 8px;color:var(--fg);white-space:pre-line}
.lyrics .label{margin:0;color:var(--hint);font-size:12px;line-height:16px}
.plain,.sources{list-style:none;margin:0;padding:0}
.plain li,.sources li{display:flex;align-items:center;gap:8px;padding:8px 0;border-bottom:1px solid var(--line)}
.plain li:last-child,.sources li:last-child{border-bottom:0}
.grow{flex:1;min-width:0;overflow-wrap:anywhere}
.wide{width:100%}
.block{display:grid;gap:8px}
`

const feedback = `
.fb-message{color:var(--fg);white-space:pre-line;overflow-wrap:anywhere}
.fb-notes{margin:0;padding-left:20px;display:grid;gap:4px;overflow-wrap:anywhere}
.picture{display:block;width:100%;padding:0;border:1px solid var(--line);border-radius:8px;overflow:hidden;background:var(--field);cursor:zoom-in}
.picture img{display:block;width:100%;height:auto}
.picture-dialog{width:fit-content;max-width:calc(100vw - 32px);max-height:calc(100vh - 32px);padding:0;border:0;border-radius:12px;background:var(--panel);cursor:zoom-out}
.picture-dialog::backdrop{background:var(--scrim)}
.picture-dialog img{display:block;max-width:100%;max-height:calc(100vh - 32px)}
.picture-dialog .btn{position:absolute;top:8px;right:8px}
`

const phones = `
@media (max-width:899px){
  .shell{grid-template-columns:minmax(0,1fr)}
  .sidebar{position:fixed;z-index:20;top:0;bottom:0;left:0;width:min(288px,86vw);height:auto;transform:translateX(-100%);visibility:hidden;transition:transform .2s cubic-bezier(.22,1,.36,1),visibility 0s linear .2s}
  .drawer-open{overflow:hidden}
  .drawer-open .sidebar{transform:none;visibility:visible;box-shadow:var(--shadow);transition:transform .2s cubic-bezier(.22,1,.36,1)}
  .menu-btn,.close-nav{display:inline-flex}
  .topbar{gap:8px;padding:0 8px 0 4px}
  .content{padding:12px 8px}
  .nav-item{height:44px}
  .btn,input:not([type=checkbox]),select,.segmented button{min-height:44px;font-size:16px}
  .field-inline{min-height:44px}
  button.text-link{min-height:44px}
  .btn.icon{width:44px}
  .search{max-width:none;flex-basis:100%}
  .toolbar .hint{margin-left:0}
  .stats{grid-template-columns:repeat(2,minmax(0,1fr))}
  .stat:last-child:nth-child(odd){grid-column:span 2}
  .opt{display:none}
  .data td.nowrap{white-space:normal}
  .phone-only{display:block!important}
  /* A row whose cells need a phone's whole width, one under another. */
  .stacks thead{display:none}
  .stacks tr{display:grid;gap:8px;padding:12px 0;border-bottom:1px solid var(--line)}
  .stacks tr:last-child{border-bottom:0}
  .stacks td{padding:0;border:0;text-align:left}
  .title-block{display:grid;justify-content:start;gap:0}
  .title-block h1{font-size:16px;line-height:22px}
  .who{max-width:none}
}
@media (prefers-reduced-motion:reduce){.sidebar{transition:none!important}}
`

/**
 * The admin page's styles: DESIGN.md's tokens (pageTokens) in both themes,
 * following the system's colour scheme, and the panel's few components.
 */
export const adminStyles = tokens + base + controls + shell + panels + tables + curation + feedback + phones
