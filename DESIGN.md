# Church Hub design system

The visual rules every screen of the client follows: tokens, type, components and states.
Open this before building or restyling any UI. The reference screens are on the design canvas: https://claude.ai/artifact/8PwuVT7h6U9rZFSCsEECYp

## Direction

This is a quiet, near-monochrome tool UI in the spirit of the Framer editor, built for an operator running a live service, often in a dim room.

- **Restyle only.** The layout and features stay as they are: songs on the left, the preview in the middle, Bookmarks / History / Programs on the right, and the Bible search flow. A new screen follows the same structure.
- **Colour has a job, or it isn't there.** There are only nine hues:
  - blue for the primary action and focus
  - red for what is on the projector now
  - gold for the musical key (gamă)
  - yellow for a bookmark, and for the words a search found (`bg-bookmark/35` behind them)
  - green for a healthy connection
  - orange for a warning: something needs the operator's attention before it works as expected (a song missing from a presentation, a reference that matches no verse, unsaved changes, a source that failed, a conflict, a recording that dropped audio). An icon, a short line of text or an outline, with the details in body text; a warning box is `bg-warning-tint` with a `border-warning/40` outline. Never for what is live (red), the key (gold), a bookmark (yellow) or an error that stopped an action (that says so in plain text)

  - rose for danger: an action that deletes, clears, stops or signs out and can't be undone. A delete or stop icon button rests in grey and turns `danger` on hover (the phone live bar's Stop is the exception, see Phones) (with a `bg-danger-tint` fill where it has a background); a menu item or text button that destroys is `danger` text; the button that confirms it in a dialog is `danger-fill` with white text. An error that stops the work is `danger` too: a field error, a failed load or save (`danger` text, in a `bg-danger-tint` box where it needs one), and the error toast (`danger-fill`, white text). Rose, not the projector's red, so a delete button never reads as "on screen". Never for what is live (red), nor a warning that lets the operator go ahead (orange)
  - YouTube's red (`stream-fill`) for one thing only: the button that starts and stops the livestream, because everyone knows it from there. Brighter than the projector's red, with white text; never for another button, a badge or an outline
  - on the Mixer page only, meter colours like a console's: green for the signal, amber in its top 6 dB, red for a meter that clipped and for gain reduction (the projector's red never shows there)

  Everything else is grey.
- **No decoration:**
  - no gradients, glows or fades (the app mark's ember tile is the one gradient)
  - no coloured icon tiles
  - no pulsing dots (the livestream's button moves, because it says what the stream does: see Components)
  - no entrance animations
  - no "Live" label on the current slide, because the red outline says it (a livestream's own pages carry one: see Livestream videos)
- **Selection is a grey fill,** never a coloured one.

## Tokens

Both themes use the same names. The light values are darker so that every text role passes WCAG AA on its own surface.

| Token | Dark | Light | Use |
|---|---|---|---|
| `bg-app` | `#111111` | `#f1f1f1` | Window background, page header |
| `bg-panel` | `#161616` | `#ffffff` | Panels, sidebar, popovers |
| `bg-field` | `#232323` | `#f1f1f1` | Inputs, segmented controls, secondary buttons |
| `bg-raised` | `#242424` | `#ffffff` | Header secondary buttons (filled, outlined) |
| `bg-selected` | `#2b2b2b` | `#e6e6e6` | Selected row or tab |
| `bg-hover` | `#262626` | `#ececec` | Row and icon-button hover |
| `border` | `#262626` | `#e3e3e3` | Panel outlines, dividers (1px) |
| `border-strong` | `#3d3d3d` | `#cccccc` | Outline-only buttons such as "⋯" |
| `text` | `#ffffff` | `#111111` | Titles, active labels |
| `text-body` | `#e6e6e6` | `#222222` | Lyrics, verses, resting list titles |
| `text-label` | `#a6a6a6` | `#444444` | Nav labels, icons, secondary labels |
| `text-hint` | `#999999` | `#5e5e5e` | Counts, categories, placeholders, timestamps |
| `primary` | `#0070dd` | `#0070dd` | Primary button (white text), links in light |
| `focus` | `#0099ff` | `#0070dd` | Focus ring |
| `live` | `#eb5757` | `#ce2c31` | Outline, number and dot of what is on screen |
| `live-tint` | `rgba(235,87,87,0.06)` | `rgba(206,44,49,0.05)` | Fill behind the live row |
| `live-fill` | `#ce2c31` | `#ce2c31` | Solid fill of a badge marking what is live (the current OBS scene), with white text (5.2:1) |
| `key` | `#f0c040` | `#7d5c00` | Musical key text ("Do major") |
| `bookmark` | `#f5c041` | `#a67c00` | Filled bookmark icon |
| `warning` | `#ff8a3d` | `#a84300` | Warning icon, text and outline (7.7:1 on panel dark, 6.1:1 light) |
| `warning-tint` | `rgba(255,138,61,0.10)` | `rgba(168,67,0,0.08)` | Fill behind a warning box |
| `warning-fill` | `#a84300` | `#a84300` | Solid fill of a button that goes ahead despite a warning, with white text (6.1:1) |
| `danger` | `#fb7185` | `#be123c` | Destructive and error text, icon and outline: delete, clear, stop, sign out, a failed save (6.7:1 on panel dark, 6.3:1 light; at least 5:1 on every surface) |
| `danger-tint` | `rgba(251,113,133,0.10)` | `rgba(190,18,60,0.07)` | Hover fill behind a destructive icon button or menu item; the box behind an error message |
| `danger-fill` | `#be123c` | `#be123c` | Solid fill of the button that confirms a destructive action, and of the error toast, with white text (6.3:1) |
| `stream-fill` | `#e60000`, hover `#cc0000` | the same | Solid fill of the livestream's start and stop button, with white text (4.8:1, hover 5.9:1). YouTube's own `#ff0000` leaves white text at 4:1, too faint. Only that button uses it |
| `ok` | `#30d158` | `#1f9d55` | Connected or active status dot |
| `meter` | `#3ccf6e` | `#1a8a45` | A meter's signal, the analyser and the spectrogram's ramp (Mixing); 3.9:1 on `bg-field` in light, 7.7:1 in dark |
| `meter-hot` | `#f2b233` | `#a86d00` | A meter's top 6 dB, up to full scale (Mixing); 3.8:1 on `bg-field` in light, 8.4:1 in dark |
| `clip` | `#ff3b3b` | `#e01e25` | A meter that reached full scale, held until clicked, and the gate's and compressor's gain reduction (Mixing only, where nothing shows the projector's `live` red); 4.2:1 on `bg-field` in light, 4.5:1 in dark |
| `keycap-bg` | `rgba(255,255,255,0.06)` | `rgba(0,0,0,0.05)` | Shortcut keycaps |
| `keycap-ring` | `rgba(255,255,255,0.08)` | `rgba(0,0,0,0.12)` | Keycap outline (inset 1px) |
| `scrollbar` | `#333333`, hover `#4a4a4a` | `#c4c4c4`, hover `#a8a8a8` | Thin scrollbar thumb |
| `slide` | `#000000` | `#000000` | Projector preview, the same in both themes |
| `flash` | `#ffffff` | `#ffffff` | The camera sync's flash (Settings › Livestream › Cameras), lit on `slide` black; the same in both themes |
| `mark-from`, `mark-via`, `mark-to` | `#feb361`, `#ec5a5a`, `#c81f69` | the same | The app mark's ember gradient, from top-left to bottom-right. Only the mark uses it |
| `apple`, `on-apple` | `#ffffff`, `#000000` | `#000000`, `#ffffff` | The Sign in with Apple button's fill and its logo and title (Apple's black or white button). Only that button uses them |
| `term-*` (black, red, green, yellow, blue, magenta, cyan, white, their `bright-` twins, `selection`) | `#f07a72` red, `#7cc88a` green, … | `#b4232b` red, `#2a7a3b` green, … | A terminal's ANSI colours in Mixer › Agents, what a program prints: each 4.5:1 or more on `bg-panel` (black is a background). Only the terminal uses them; its text, cursor and background are `text-body`, `text` and `bg-panel` |
| `shadow-popover` | `0 12px 32px rgba(0,0,0,0.55)` | `0 12px 32px rgba(0,0,0,0.12)` | Popovers, menus, modals, tooltips |

Never use a raw hex or a palette class (`bg-zinc-800`, `text-purple-500`) in a component. Add or reuse a token instead.

## Type

- **UI:** Inter (bundled, works offline), on one scale:
  - 14px/20px (`text-sm`): rows, labels, buttons and desktop inputs; the body size.
  - 12px/16px (`text-xs`): meta such as counts, categories and timestamps.
  - 13px weight 500, `text-fg`: sidebar group titles.
  - 16px/24px (`text-base`): section and modal titles, and every input on a phone, so iOS never zooms.
  - 18px/28px weight 600 (`text-lg`): page titles.
  - 11px weight 500: keycaps only, the floor.
  - Nothing smaller, and no all-caps.
- **Slides:** Fira Sans 600. It appears only inside the black projector preview and its thumbnails.
- **Numbers:** counts, positions ("2 / 6") and times use `font-variant-numeric: tabular-nums`.
- **Capitals:** never use all-caps labels or eyebrow text above headings. Use sentence case everywhere.

## Shape, spacing, icons

- **Radii:** 8px for buttons, rows and fields; 10px for inputs, popovers and the program picker; 12px for panels; 5px for keycaps.
- **Heights:** rows are 32px (nav), 40–48px (lists) and 44px (mobile touch). Buttons are 32px in headers and 36px for Previous / Next.
- **Spacing:** a 4px base. Use 16px page gutters, 12px between panels and 8–10px inside panels.
- **Elevation:** declare it once. A panel is `bg-panel` with a 1px `border`, and no shadow. Only popovers get a shadow (`0 12px 32px rgba(0,0,0,0.55)` dark, `0.12` light).
- **Icons:**
  - Lucide, line only.
  - The stroke scales with size so every icon renders about 1px thick: 1.5 at 16px, 1.75 at 14px, 2 at 12px, 2.4 at 10px.
  - The Songs icon is a document with a note.

## Components

- **Logo:** the app mark, Ember Arch (a white pointed-arch church window whose four panes are parted by a cross, on a square of radius 5.4/24 filled with the ember gradient), followed by "Church Hub" in Inter 600 14px. It is not a dropdown.
- **Sidebar:**
  - About 248px wide (as wide as its names need), on `bg-panel`. On a computer its right edge drags between 224 and 400px (arrow keys too); narrower than 150px it collapses to its icons, a double click resets it, and the device keeps the width.
  - Pages are grouped under white 13px titles: Live / În desfășurare (Control Room), Library / Resurse (Songs, Bible, Presentations, Music, Gallery) and Tools / Instrumente (everything else, custom pages too, and Mixer, then Settings, last of all), with a hairline between groups. Settings > Sidebar moves any page to another group.
  - Rows are 36px tall, with an 18px line icon, a 14px label and the F-key keycap. The selected row is `bg-selected`.
  - The list is one level deep: a page with pages of its own (Mixer) shows them as tabs at its top, which each device moves and hides (`docs/design/mixing.md` "Tabs"), never as rows of the sidebar.
  - Settings is a page row like the others, always right below Mixer, also where someone moved that page (with no Mixer in the list, Settings is the last page). It can't be moved or hidden.
  - Every row has the same right-click menu (a long press or the Menu key too), Settings as well: open in a new window, always open in a new window, customize the sidebar. Rows whose place is fixed leave out move and hide.
  - The bell in the header is 32px (a finger gets 44px in height), under the mark while collapsed.
  - Feedback is the last row under the pages, a page row's size; it opens the picture-and-message tool, and is never on a projector window.
  - Under the pages, the footer is sections parted by hairlines: the mixer's recording while one plays or is paused (its name, then play or pause and stop, in the music player's look), the music player while a track is loaded (the track, then previous, play or pause, next, stop and the volume in one row; where the section is narrow the track goes on its own line above the controls, which never change size), then the user row (a 32px avatar with the name above the role), then Collapse.
  - On the web app the user row is the church menu: the church's initials (a quiet `bg-field` square) with its name above who you are in it. It opens upward as a popover (a bottom sheet on a phone, 44px rows): the church open here once (its name over its city), "Switch to" with the others only when there are any (a search past five, and always for a super admin, whose list is "All churches"), "Join or start a church", then the signed-in account's email once as quiet text and Sign out. No label appears twice, and leaving the church lives in Settings › Church Hub Cloud ("This device"), behind a confirmation, as does deleting the account ("Delete account", last, signed in only), whose confirming sign-in brings the app back signed out with the church menu saying the account is deleted. The account page (`/account`, the stores' deletion link) stands alone, like the no-access page: the app's mark on top, then a narrow centred column: the sign-in buttons when signed out; the account's email, an outlined "Delete account" behind the same confirmation, and a quiet Sign out when signed in. A guest's reads "Choose your church · Sign in", outlined with `border-strong` so the way in stands out. A super admin also gets an Admin row under the pages. The sidebar's mark and name link to the site's home page (`/`).
- **Sign-in buttons:** one per provider the backend offers, Apple first, each the same size (44px on a phone, 36px in a menu or dialog, full width; 32px in an action row), radius 8px, its provider's mark at 16px before an Inter 14px/500 title: "Sign in with Apple" on `apple` with `on-apple` (Apple's black button in light, its white one in dark), "Sign in with Google" outlined with `border-strong` around Google's colour "G". Those two marks and the Apple button's fill are the one exception to the seven hues besides the app mark, as the providers' guidelines require. With one provider there is one button; a sign-in started from no button goes straight to it. The PC's Church Hub Cloud sign-in (onboarding, Settings › Church Hub Cloud) uses the same buttons in its cards; a control that only asks for a sign-in (choosing the cloud, editing the church's page) shows them under itself when there are two. The onboarding's Cloud step, where the sign-in is the one thing asked, uses the hero variant instead: "Continue with Google" first, full width, 48px, Inter 16px/500 on `text` with `bg` (Google's dark button in light, its light one in dark) and its colour "G" at 20px; then "Continue with Apple", 44px, on `on-apple` with `apple` and an inset `border-strong` (Apple's white-outlined button in light, its black one in dark), and any other provider outlined; all radius 8px. While the browser is open the chosen button shows a spinner in place of its mark, and only the others dim.
- **Live card:**
  - Sits in the sidebar footer, above the user row.
  - Shows the live slide at full sidebar width with the `live` outline, then the title and "Chorus 2 / 6", then two equal buttons: gray Previous and blue Next.
  - Appears on every page that has no preview of its own. Song view, Bible, the Schedule presenter and Control Room have their own preview and hide it.
- **Live row:** what is on the projector gets a `live-tint` fill, a 1px inset `live` outline, and a `live`-coloured number. It never gets a "Live" text badge.
- **The big preview never gets a red frame.** The operator rejected it. The outline marks the row in the list. Only the small sidebar live-card thumbnail carries it.
- **Preview controls:**
  - `[← keycap] Previous`: `bg-field`.
  - `Next [→ keycap]`: `primary`. It reads only "Next"; never put the next slide's name in it.
  - Hide sits next to the preview with an `esc` keycap.
  - The choices about the preview are square icon buttons at the row's left edge (`IconMenu`: 36px, `bg-field`, an 18px icon in `text-label`), Previous / Next staying centred: first the screen it shows (`MonitorSwap`, a monitor with two swap arrows; wherever a preview has it, each screen in its list with a quiet pencil at the row's end that edits it in a modal over the page), then, on the song only, the chords the user sees (a guitar). Each tooltip says what the button does and what is chosen ("Chords: Default chords"). Anything but the default chords fills the guitar, on `bg-selected` with an inset `line-strong`, as a set bookmark is filled.
  - Their menus open upwards, drawn over the page so no panel cuts them off; without room above they open downwards, or scroll inside. A menu closes when its button is hidden. As a sheet on a phone they dim the page, and a tap outside only closes them.
  - As the preview narrows, Previous and Next sit tighter, then keep only their arrows, so they stay centred. In a column dragged too narrow for one line, the choices go to a second line, still at the left.
  - Below 1024px there is no such row on the song and the Bible: the same buttons, 44px under a finger, sit at the right of the preview's top row, the screen last.
- **Keycaps:** 18px tall, at least 20px wide, 11px/500, `keycap-bg` with an inset `keycap-ring`. Arrows are drawn as icons, not glyphs.
- **Header buttons:**
  - Secondary actions ("Download songs", "Load from file") use `bg-raised` with an inset `border`.
  - "⋯ More actions" is outline-only: transparent, with an inset `border-strong`, and the icon in `text`.
  - The primary action is `primary`.
  - On a phone they are the top bar's icons (see Phones).
- **Key and category:**
  - On the same baseline, category first in `text-hint`, then the key in `key` 500.
  - The key is never blue or light blue.
- **Bookmark:** outline icon in `text-label`; filled in `bookmark` when set.
- **Count badge:** how many wait (unread messages, open proposals): an 18px pill in `primary` with white 12px/500 tabular numbers, after a title (a sidebar row, a panel header, a phone tab), read out as "2 waiting". Nothing at zero.
- **Proposals:** a side panel like Marcaje (Propuneri), right after Marcaje and before Programe in the right column of the song, songs list and Bible pages, and in the same place among a phone's tabs, with the count badge on its header and tab. The operator answers the waiting ones there; the Worship team sees its own and withdraws them. No header button. Each one is also a card in Messages' first room (see Messages); the Control Room shows only its queue.
- **Messages:** one panel: the rooms as tabs on top (`SegmentedTabs`, each as wide as its name, with its count badge; what doesn't fit scrolls sideways, the open one in view), then the notifications bell and, for who manages the chat, + (new room) and ⋯ (the open room's actions). Under them the conversation, at most 768px wide and centred, the composer pinned at its bottom. A sender's name and time head each turn; their messages within five minutes follow 4px apart, turns 12px apart, a day separator between days. Others' bubbles are `bg-field`, one's own `bg-selected` on the right. A proposal is a card in a `bg-panel` box with a 1px border: an inbox icon before the title, the note, then the operator's buttons while it waits, else its state in `text-label`. On a phone there are no tabs: the open room is the top bar's title, a menu of the rooms (its chevron says so) over the word "Messages", with Share beside it and the notifications bell and the room's actions under ⋯. Empty: an icon, "No messages yet." and a hint.
- **Preview panel:** the panel keeps the height its row gives it, whatever slide is on screen. Previous / Next sit at its bottom, and the screen fills the room above them (a size container, `PreviewStage`), as large as its proportions allow and centred both ways. The buttons never dim while a slide change is in flight; extra presses are ignored instead.
- **Last song button** (`LastSongButton`): with no song on the screens, the way back to the one shown last: a `bg-raised` button with a history icon, "Last song", and always the song's title, cut when short of room. It stands where the song on the screens is named while there is one: over the control room's preview, on a line of its own where the clock leaves it no room, and in the headers of Songs. Where the page's title needs the room it is in the ⋯ menu instead (the list below 1024px, a song's page below 1536px). It only opens the song's page.
- **A web page for no presentation** (`QuickWebPageButton`): a globe and "Web page" beside Share at the Control Room's top right (on a phone, in its ⋯ menu) opens one for the operator alone, at Google, with the cursor in its address, and Show already at the top right: there is nothing to show yet. Left open for later, its name takes the button's word (at most 160px, 96px below 1280px; below 1024px the globe stands alone), and a press goes back to it as it was; while the page is in the preview, a press puts the cursor in its address; while it is on the screens, it opens the next one.
- **Web page in the Control Room** (`WebPagePanel`): a page got ready or on the screens takes the preview's place, as large as it fits; the queue's column hides behind the list button at the top left. **Top row:** that button and the page's name at the left; at the right "Only you see this page" and the clock, once it is on the screens the lamp, and at the end the page's one button (36px): "Show the web page" (primary) or, on the screens, "Hide the web page" (raised, with its Esc). **Over the page** just opened to be shown, dimmed (`bg-black/60`), in its middle: "Show the web page" (primary, 64px, `text-xl`) and beside it "Let me set up the screen first"; one under the other, 56px, where the page is narrow. The second makes Show glide (350ms) to its place at the top right, with a `focus` ring around it for 1.6s, which alone shows where it went under reduced motion. Show and Hide share that place and what is around it moves, so for half a second after each change the whole preview takes no press (`HurriedPressGuard`), and a double press can't undo itself or reach the page; Escape hides at once all the same. **Second row**, as in a browser: back, reload, the address, the zoom, the sound, Section, Control or View only, close. The address takes words too and searches them on Google; at Google's first page it is empty, with "Search Google or type an address" in it. The sound button turns it off and on, and a mouse resting there (or the keyboard's focus) opens the page's volume under it (`WebPageSound`, 216px: a slider with its value in figures); the open slider never keeps Escape from the page unless the focus is in it. **Section** chooses the only part of the page the screens show: a row of its own takes the second row's place (what to do, Cancel with its Esc, "Use the section" in primary), the page is dimmed (`bg-black/60`), and a drag draws a frame on it (2px `focus`, 12px white handles on its corners and sides), moved by its middle, pulled by its handles or worked with the arrow keys; it stops where it is as small as it can be, and the row says so. Nothing reaches the page or the screens until "Use the section"; Escape leaves the tool, not the screens. A section in use fills its button with `bg-selected`, with an X beside it for the whole page, and stays bright on the dimmed preview, in a 1px white outline, never the projector's red. While the page has the keyboard a 2px `focus` line runs around it; Escape still takes it off the screens at once. **Under it**, while only the operator sees it: the screens' picture outlined in `ring-live`, what is on them, their own Hide, Previous and Next. A page the operator opened keeps the preview whatever goes on the screens, so no click or key meant for it reaches the one the church sees; a click on the screens' picture goes back to that one. On a phone: a row with "Only you see this page" or the lamp and that button at the right (44px), the picture (the same two choices over it first), a row of tools (back, zoom, sound, section, keyboard; beside the sound its volume in figures, a tap on which opens the slider, so one tap still silences the page; the same on any screen worked by touch), a touchpad (while a section is chosen, in place of both: Use the section, Whole page, Cancel, 48px each), and the live row only while something else is on the screens, with its Stop at the right end.
- **Add window** (`AddItemDialog`, from every Add, and Ctrl+K / Cmd+K): one search over the kinds of items. The field on top has the keyboard and keeps it: arrows choose, Enter adds what is chosen, Escape goes back; the three keys stand along the bottom (none on a touch screen). **Nothing typed:** the kinds, one line each, a chevron for the window each opens. **Something typed:** the matches under small headings (a passage or a web address first, then a kind that starts so, then songs, pages used before, videos, presentations and scenes, the group whose name fits best on top), the first one chosen on `bg-selected` with an Enter keycap; beside them what the chosen one holds (the song's words, the verses, the page itself) with Add under it. A click only chooses, so nothing goes in unseen; a double click adds. On a phone a tap opens the match on a page of its own, with Add at its bottom.
- **Section bar** (`WorkspaceSectionBar`): on a computer, the Songs, song and Bible pages show and hide their sections (Bookmarks, History, Proposals, Presentations, and on their page Topics, Music and Versions) from a slim panel at the right end of the content, under the page's header row and as tall as the sections. One 36px wide button a section (44px for a finger): its 16px icon and under it its name, one short word at 12px that reads from top to bottom, `bg-selected` while it is shown, a small count badge on its corner for what waits in it (proposals, new versions). On a window too short for every name they are cut, never the icons, and a tooltip to the left says the whole one. A click shows it, another hides it; the last button, at the bottom, hides them all and brings the same ones back. A hidden section leaves nothing on the page, never a folded header. A section's header ends with its own hide button (a minus). The device keeps what is shown. A phone and a tablet have tabs instead.
- **Column toggle:** the hide/show button on a column divider sits at the top, level with the panel headers. The last column has one (a chevron) where the section bar doesn't hide it, and so does the preview's ("Show preview"): a panel opening or closing, never an arrow that could pass for the slides' next; while the preview is hidden it sits in the middle of the gap its two dividers leave. On the web app (not the landing's demo) the preview's column opens hidden, its width shared by the columns beside it, until the operator shows it; the device keeps that choice.
- **Start-up screen:** a static skeleton of the page being opened, in the theme's colours (three columns for Songs, Bible and Presentations; a stage for Control Room; a nav and panel for Settings). The status sits in a small card at the bottom. No full-screen spinner.
- **Web app start:** from the sign-in coming back (or a church picked) to its pages, one status card in a 384px column (the logo row above it), drawn in the same place on every page load: a one-line status with a small spinner, and a 4px `primary` bar that fills by step. Only its words change, so nothing moves; it stays until the app has drawn its page. No skeleton here. There is no sign-in page: signing in and choosing a church happen in the church menu.
- **App icons:** the app icon on every platform, the favicon, the Apple touch icon and the PWA icons are the app mark, rendered from `app/tauri/app-icon.svg`: full-bleed for Windows, Linux and the web, on Apple's 824px grid with a soft shadow for macOS (`app-icon-macos.png`), square and opaque for iOS (`app-icon-ios.png`), and an adaptive foreground and background for Android (`app-icon.json`). The theme colour stays `#0070dd`.
- **Livestream button:** on the Live Stream page, under the settings buttons and never in the header: a tile in `stream-fill`, radius 12, 240px wide at the right end of its row and as tall as the panel beside it (150px); on a phone the whole width, 144px tall. In its middle, one under the other: a 40px icon, its name in 18px/600 white and a 14px/500 line (room for two) saying what the livestream does. It keeps its size, its place and its red whatever the stream does. The icon says which: a still record sign (Start livestream), an arc turning around it (Starting…, with the countdown on the line and a thin white bar along the bottom edge; a press offers to cancel), waves going out from it over the word "Live" (Stop livestream), an arc turning back around a square (Stopping…). "Live" and its waves wait until YouTube says viewers can watch: until then it is Stop livestream with the turning arc and "Not live yet", or with the still sign once YouTube gets no video, ended it or can't be asked. With reduced motion the four icons stand still and still differ. Only while there is nothing to stream to do its icon and name dim (50%), and its line, in full white, says what to connect.
- **Livestream panel:** what to share of the livestream, beside the button and taking the rest of its row (under it on a phone). **On top** a switch, YouTube or HLS player (YouTube until it is changed, then as it was left on this device); beside it how that player does, in at most two lines, with a still dot or an orange triangle before the words, green only for what reaches viewers; at the right end its icons (open, Studio or embed, copy the HLS link), dimmed while there is no link. **Under them** the whole message to share, in `bg-field`, as tall as the church's text (it scrolls past 280px) and the same before and after there is a link, with the chosen player's link in it, "Copy message" as the primary button and "Edit message" for who may change settings; it is copied, never sent. Until there is a link, a turning arc and the words that say when it comes stand in its place. From the start's countdown on the link is there, marked "Link not ready yet" until YouTube says viewers can watch. An HLS player with no page yet has the one step that is missing in the message's place. What is wrong (a failed start, OBS's stream not coming in, an upload's error) covers the message until it is closed. The source is a setting: its card on top shows it, never this panel.
- **Nothing moves on the Live Stream page:** settings, button and panel, scenes: each has its place and its height, whatever the livestream does.
- **Tooltips:** one for the whole app (`ui/tooltip`, installed once per page), 12px/500 `bg-app`-coloured text on `text` with radius 6 and a small arrow, at most 320px wide. It shows after 350 ms of the mouse resting on a button (at once when moving on from another), and right away on keyboard focus; never on touch; Escape, a click or an open menu puts it away.
  - An icon button needs only its `aria-label`, in English and Romanian: the tooltip shows that name. Never a `title` (lint refuses it, and an icon button without a name).
  - `data-tooltip` says more than the name: a shortcut, why the button is greyed out, a text cut off. A button whose words already say it all gets none; `data-tooltip=""` keeps one away.
  - It opens below its button and moves to where there is room; `data-tooltip-side`, on the button or on what holds it, picks another side (the collapsed sidebar's open to the right).
- **Scrollbars:** thin (10px track, 3px transparent border, radius 8) in the `scrollbar` token.
- **Focus:** a visible 1px inset `focus` ring on inputs. Keyboard focus on controls uses the same colour.

## Layout

- **Wide screens:** on screens 1360px and wider, the window never scrolls. Panels fill the height, and their lists scroll inside.
- **Fill the space:** a section uses the room it has, at any window or panel size, by CSS alone (container queries, wrapping flex or grid; never a resize listener). An empty state that is the only thing in its place fills it, centred both ways (`EmptyState`); in a card or list with other content it stays compact. Cards side by side end level; when their contents differ too much for that, stack them at full width, because stretching a card only moves the hole inside it. A list with nothing open beside it takes the whole width. Text stays under about 90 characters a line, and fields and buttons keep a sensible width.
- **Narrower screens:** panels wrap.
- **Slider for a thumb** (`ui/slider`, `size="touch"`): the whole row wide and 44px tall, a 10px track filled in `primary` up to a 28px handle, its value in figures beside it. For a value moved while things run, on a phone (the music's volume).
- **A phone's top bar:** every page has the same one (`PageHeader` draws it): one line of 56px on `bg-panel` over a 1px `line`, its colour behind the status bar too. Left to right:
  - One 44px button: the menu on a page of the menu (its icon carries a `primary` dot while messages wait unread and Messages has no tab), a bare Back chevron on a page inside another (back where the user came from, else to the parent), an X in the song editor, which leaves without saving.
  - The title at 17px/600, cut short with an ellipsis, never wrapped; the page's facts under it at 12px in `text-hint` (a song's category and key, a presentation's items, the mixer in use). A title that chooses (the Messages room) or a fact that does (the mixer) has a small chevron.
  - At most three buttons: bare 22px icons in `fg` that take taps 44px around them, ⋯, then the primary, a 40px filled square, always last. Only Save and Import keep their word. The order of use decides what stays out of ⋯; every button hidden there has its icon and name.
  - In the phone app, while the church computer is off: a quiet crossed-out monitor in `text-label`, 44px, before those buttons (`ChurchPcStatus`); tapped, it says what still works. A page that needs the computer keeps its name in the bar and says so in its place.
  - What a page says about itself (a description, a search, tabs) stays in the page and scrolls. A page that loads or is refused keeps the bar, with the menu.
  - The slide editors, over the whole window, have the bar too (`FullWindowPage`).
- **Phones:** bottom tabs (Songs, Bible, Messages, Control room, Music; no "More"), a live mini-player above them, and the side panels in a bottom sheet. Every other page, settings and the account open from the menu button in the top bar. The top bar stays at the top and the bars at the bottom; only the content between them scrolls, never the page itself. The song has no preview there, so the chords button (44px) sits in the slides' own top row, before the slide counter, and opens a sheet at the bottom of the screen. The live bar above the tabs is one row of 56px buttons, the same on every page, the control room too, there only while something is on the projector (nothing on: the tabs alone, or the Show of a verse just found or a slide staged, by itself): the screen (the way to the control room, a black frame of one size with the screen's picture in it, outlined in `ring-live`; no word: its name is spoken), the content's icon, Stop, then Previous and Next as 56px squares, all spaced evenly. A waiting verse's Show takes the free room instead of Stop, the screen keeping its size and place. Stop is the one stop button that rests in rose (`bg-danger-tint`, a filled `danger` square), because it is the bar's emergency control. While a message is typed (`data-message-input`) or the on-screen keyboard shows (`data-keyboard-open`), the live bar, live strip and tabs step aside for it and come back after. On the Music page, bars bounce in the playing track's tile while it plays (phones only; still for reduced motion). The window is the screen the browser shows (`dvh`), ends above the on-screen keyboard, keeps clear of the status bar, and the bottom bars paint behind the home indicator.

## Livestream videos

The pages where people watch a church's livestreams (`/live`, `/embed`, `/videos` on the hub) and the app's Videos page (`features/church-videos`).

- **The video leads:** nothing beside or above it but a 56px header with the church's name. It is as wide as the window lets it be whole, edge to edge on a phone; title, date, then Share and Embed sit under it.
- **The player is dark in both themes,** like the projector preview: controls, title and subtitles are white on `bg-black/55` or darker over the picture, and the position's fill is white. Its focus rings are white. The controls hide while it plays and nothing moves.
- **Live badge:** a livestream that runs now carries the `live-fill` badge with the word "Live", on its picture and beside its title: here it speaks to people watching, not to the operator. An ended one carries its length instead.
- **Grid:** 16:9 pictures with 10px corners, the title in at most two lines and the date under it, as many across as fit (one on a phone). A video with no picture shows a video icon on `bg-field`.

## Mixer

The Mixer page has its own workspace rules, Ableton's interaction ideas in this system's look: `docs/design/mixing.md`.

## Light and dark

- **Matched features:** every screen exists in both themes, with identical features.
- **Token swaps only:** the light theme is a token swap, never a separate layout.
- **Light-mode contrast:** check light mode for contrast whenever a colour changes:
  - 4.5:1 for text
  - 3:1 for icons, outlines and keycaps
