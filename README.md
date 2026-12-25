<p align="center">
  <img src="app/tauri/icons/icon.png" alt="Church Hub" width="96" height="96">
</p>

<h1 align="center">Church Hub</h1>

<p align="center">
  Songs, the Bible and programs on every screen of the church, with the mixer, the live stream and the worship team in one app.
</p>

<p align="center">
  <a href="https://github.com/radio-crestin/church-hub/releases/latest/download/church-hub-macos-arm64.dmg"><img src="https://img.shields.io/badge/macOS-Apple%20Silicon-2f81f7?style=for-the-badge&logo=apple&logoColor=white" alt="Download for macOS (Apple Silicon)"></a>
  <a href="https://github.com/radio-crestin/church-hub/releases/latest/download/church-hub-macos-x64.dmg"><img src="https://img.shields.io/badge/macOS-Intel-2f81f7?style=for-the-badge&logo=apple&logoColor=white" alt="Download for macOS (Intel)"></a>
  <a href="https://github.com/radio-crestin/church-hub/releases/latest/download/church-hub-windows-x64.exe"><img src="https://img.shields.io/badge/Windows-x64-2f81f7?style=for-the-badge&logo=windows&logoColor=white" alt="Download for Windows (x64)"></a>
</p>

<p align="center">
  <a href="#download">Download</a> ·
  <a href="#features">Features</a> ·
  <a href="https://hub.radiocrestin.ro">Website</a> ·
  <a href="docs/development.md">Development</a>
</p>

<p align="center">
  <img src="docs/screenshots/songs-view.png" alt="A song open in Church Hub: its slides on the left, the live slide in the middle, Bookmarks on the right">
</p>

## Download

Free, for the church computer that drives the projector and the screens.

| Platform | Installer |
|---|---|
| macOS, Apple Silicon (M1 and newer) | [church-hub-macos-arm64.dmg](https://github.com/radio-crestin/church-hub/releases/latest/download/church-hub-macos-arm64.dmg) |
| macOS, Intel | [church-hub-macos-x64.dmg](https://github.com/radio-crestin/church-hub/releases/latest/download/church-hub-macos-x64.dmg) |
| Windows, x64 | [church-hub-windows-x64.exe](https://github.com/radio-crestin/church-hub/releases/latest/download/church-hub-windows-x64.exe) |
| macOS with Homebrew | `brew install --cask radio-crestin/tap/church-hub` |

- **Phones, tablets and other computers** need nothing installed: scan the QR code in Settings › Phones and Church Hub opens in the browser, on the church Wi-Fi or, with Access from anywhere on, from anywhere.
- The app updates itself. Every version and its notes: [Releases](https://github.com/radio-crestin/church-hub/releases).

## Features

<table>
<tr>
<td width="50%" valign="top">

### Songs
A searchable library with categories, keys and Bookmarks. Download songs from Resurse Creștine and other churches' shared libraries, import OpenSong and PowerPoint, export to PDF and Word.

<img src="docs/screenshots/songs-list.png" alt="The songs library">

</td>
<td width="50%" valign="top">

### Song editor
Slides, words and chords in one editor, with the song's history (who changed what, and when) and its versions, such as the band's chords.

<img src="docs/screenshots/song-editor.png" alt="The song editor">

</td>
</tr>
<tr>
<td valign="top">

### Bible
Type a reference such as `Ioan 3:16` or search the text. Verses by topic, bookmarks, and slideshows on a timer. More Bibles download in the app.

<img src="docs/screenshots/bible.png" alt="John 3:16 on screen from the Bible page">

</td>
<td valign="top">

### Presentations
The service's program: songs, verses, announcements and media in order. Present it item by item, or let it run as an automated presentation.

<img src="docs/screenshots/schedule-song.png" alt="A Sunday morning program">

</td>
</tr>
<tr>
<td valign="top">

### Control room
What every screen shows, with a queue of songs, verses, music, videos and programs that Next walks through. Share a computer's screen or window on the projector.

<img src="docs/screenshots/control-room.png" alt="The control room">

</td>
<td valign="top">

### Screens and themes
The projector, a stage screen, a Chords screen for the band, the live stream and kiosks, each with its own theme, clock and chords switch. Anyone with a screen's link can watch it on a phone or laptop.

<img src="docs/screenshots/control-room-settings.png" alt="Settings › Screens">

</td>
</tr>
<tr>
<td valign="top">

### Mixing
Behringer X32 and X Air consoles: a default mix, scene and song overrides, meters, recordings, room acoustics and every console setting, with Changes and Undo. A demo mixer to try it without a console, and AI agents that can help.

<img src="docs/screenshots/mixing.png" alt="The Mixing page on the practice mixer">

</td>
<td valign="top">

### Worship team and Messages
Accounts for the worship team lead and the team, who follow the screens on their phones and propose songs, slides and verses. Group chat with the control room, with notifications and guest links.

<img src="docs/screenshots/messages.png" alt="Messages between the worship team and the control room">

</td>
</tr>
<tr>
<td valign="top">

### Livestream
Start a YouTube stream, switch OBS scenes with what is on screen, or stream to your own storage (HLS and S3) with subtitles. Webhooks send the live events to other services.

<img src="docs/screenshots/livestream.png" alt="The Livestream page">

</td>
<td valign="top">

### Live translation
The sermon translated as it is preached: listeners open a link and pick their language, as text and audio on their own phones.

<img src="docs/screenshots/live-translation.png" alt="Live translation">

</td>
</tr>
<tr>
<td valign="top">

### Music and song keys
Background music from your folders and playlists, controlled from the sidebar. Song keys lists the songs sung and their keys, for the band.

<img src="docs/screenshots/music.png" alt="The music player">

</td>
<td valign="top">

### On a phone
Every page works on a phone: browse and present songs and verses, with the live slide, Previous and Next always at the bottom.

<p align="center"><img src="docs/screenshots/phone-songs.png" alt="A song on a phone" width="220"></p>

</td>
</tr>
<tr>
<td valign="top">

### Users and permissions
Accounts with their own permissions for each part of the app, signed in with Google or by QR code.

<img src="docs/screenshots/settings.png" alt="Settings › Users">

</td>
<td valign="top">

### Backup and sync
Back up to a folder or Google Drive and restore anywhere. Church Hub Cloud keeps the library in step on every device.

<img src="docs/screenshots/backup.png" alt="Settings › Backup">

</td>
</tr>
</table>

**Also:** a gallery of images and videos for backgrounds, a slide theme editor, MIDI controllers and keyboard shortcuts, kiosk screens, light and dark themes, a Feedback button that sends us a marked-up picture of the page, in Romanian and English.

## Development

Church Hub is a Tauri app (Rust) around a Bun server and a React client. How to run, test and build it: [docs/development.md](docs/development.md).

## License

MIT

<p align="center"><sub>Made with ❤️ for churches everywhere</sub></p>
