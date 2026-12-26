<#
Times the installed Church Hub, on the PC it runs on, in about a minute, and
prints one short table. The same script runs on every version, so two versions
can be compared. Windows PowerShell 5.1 or later; nothing to install.

  powershell -NoProfile -ExecutionPolicy Bypass -File installed-app-speed.ps1

It only reads. It opens the app in a hidden Edge of its own, signed in as the
app's own window is, and that Edge can neither save nor show anything: in it
every request but a read is refused, as is every message to the player, the
Mixer and the screens, and it can't reach the internet. So the time a slide
takes to reach the projector is left out: it can't be measured without showing
one. Not during a service all the same: it keeps the PC busy.

What the app itself may write meanwhile: the account's "last used" time, and,
were Presentations never opened on this PC, its empty queue.
#>
[CmdletBinding()]
param(
  [int]$Port = 3000,
  # Edge, or Chrome: found by itself.
  [string]$Browser = ''
)
Set-StrictMode -Version 2
$ErrorActionPreference = 'Stop'
$ProgressPreference = 'SilentlyContinue'

$App = "http://localhost:$Port"
$OnWindows = $env:OS -eq 'Windows_NT'
$RestSeconds = 10
$Rounds = 3
$SongsAsked = 20
$SlowMs = 400
$Word = 'Doamne'
# Each is open once at least Many of Ready are there: its rows, not its frame.
$Screens = @(
  @{ Name = 'Songs'; Path = '/songs'; Ready = 'main button'; Many = 60 },
  @{ Name = 'Bible'; Path = '/bible'; Ready = 'main button'; Many = 60 },
  @{ Name = 'Programs'; Path = '/schedules'; Ready = '[data-testid="schedule-card-actions-menu"]'; Many = 1 },
  @{ Name = 'Presentations'; Path = '/present'; Ready = '[data-testid="control-room-queue"]'; Many = 1 },
  @{ Name = 'Livestream'; Path = '/livestream'; Ready = '[data-testid^="livestream-"]'; Many = 1 },
  @{ Name = 'Settings > Screens'; Path = '/settings/screens'; Ready = '[data-testid="screen-card"]'; Many = 1 }
)

# --- Church Hub's own processes -------------------------------------------

# Every process: its id, its parent's, name, CPU seconds and own memory.
function Get-ProcessRows {
  if (-not $OnWindows) {
    # Only to try the script on Linux: ps counts whole seconds.
    foreach ($line in (ps -e -o 'pid=,ppid=,cputimes=,rss=,comm=')) {
      $f = $line.Trim() -split '\s+', 5
      [pscustomobject]@{ Id = [int]$f[0]; Parent = [int]$f[1]; Cpu = [double]$f[2]; Mb = [double]$f[3] / 1024; Name = $f[4] }
    }
    return
  }
  $own = @{}
  foreach ($p in (Get-CimInstance Win32_PerfRawData_PerfProc_Process)) { $own[[int]$p.IDProcess] = [double]$p.WorkingSetPrivate / 1MB }
  foreach ($p in (Get-CimInstance Win32_Process)) {
    $id = [int]$p.ProcessId
    $mb = 0.0
    if ($own.ContainsKey($id)) { $mb = $own[$id] }
    [pscustomobject]@{ Id = $id; Parent = [int]$p.ParentProcessId; Cpu = ([double]$p.KernelModeTime + [double]$p.UserModeTime) / 1e7; Mb = $mb; Name = $p.Name }
  }
}

function Get-ServerId {
  if ($OnWindows) {
    $listening = Get-NetTCPConnection -LocalPort $Port -State Listen -ErrorAction SilentlyContinue | Select-Object -First 1
    if ($listening) { return [int]$listening.OwningProcess }
  } elseif ((ss -ltnpH "sport = :$Port" | Out-String) -match 'pid=(\d+)') { return [int]$Matches[1] }
  throw "Nothing answers on port $Port. Is Church Hub open?"
}

# The app: the server, the window that started it, and all they started.
function Get-AppRows($rows, [int]$serverId) {
  $byId = @{}
  foreach ($r in $rows) { $byId[$r.Id] = $r }
  $root = $byId[$serverId]
  while ($byId.ContainsKey($root.Parent) -and $byId[$root.Parent].Name -match '^church.?hub') { $root = $byId[$root.Parent] }
  $ids = New-Object 'System.Collections.Generic.List[int]'
  $ids.Add($root.Id)
  for ($i = 0; $i -lt $ids.Count; $i++) {
    foreach ($r in $rows) { if ($r.Parent -eq $ids[$i] -and -not $ids.Contains($r.Id)) { $ids.Add($r.Id) } }
  }
  foreach ($id in $ids) { $byId[$id] }
}

# --- The hidden browser, over its debugging socket --------------------------

function Find-Browser {
  if ($Browser) { return $Browser }
  foreach ($root in @(${env:ProgramFiles(x86)}, $env:ProgramFiles, $env:LOCALAPPDATA)) {
    if (-not $root) { continue }
    foreach ($exe in @('Microsoft\Edge\Application\msedge.exe', 'Google\Chrome\Application\chrome.exe')) {
      $path = Join-Path $root $exe
      if (Test-Path $path) { return $path }
    }
  }
  throw 'No Edge or Chrome found: pass its path as -Browser.'
}

$script:Socket = $null
$script:LastId = 0
# Whatever happens, the hidden browser is closed after two minutes.
$Wait = (New-Object Threading.CancellationTokenSource 120000).Token

function Receive-Message {
  $buffer = New-Object byte[] 65536
  $message = New-Object IO.MemoryStream
  do {
    $part = $script:Socket.ReceiveAsync((New-Object 'ArraySegment[byte]' -ArgumentList @(, $buffer)), $Wait).GetAwaiter().GetResult()
    $message.Write($buffer, 0, $part.Count)
  } until ($part.EndOfMessage)
  [Text.Encoding]::UTF8.GetString($message.ToArray()) | ConvertFrom-Json
}

function Send-Command([string]$method, $params = @{}) {
  $script:LastId++
  $id = $script:LastId
  $bytes = [Text.Encoding]::UTF8.GetBytes((@{ id = $id; method = $method; params = $params } | ConvertTo-Json -Depth 8 -Compress))
  $null = $script:Socket.SendAsync((New-Object 'ArraySegment[byte]' -ArgumentList @(, $bytes)), 'Text', $true, $Wait).GetAwaiter().GetResult()
  while ($true) {
    $answer = Receive-Message
    if (-not $answer.PSObject.Properties['id'] -or $answer.id -ne $id) { continue }
    if ($answer.PSObject.Properties['error']) { throw "$method`: $($answer.error.message)" }
    return $answer.result
  }
}

# Runs JavaScript in the page and gives its answer.
function Invoke-Page([string]$js) {
  $answer = Send-Command 'Runtime.evaluate' @{ expression = $js; awaitPromise = $true; returnByValue = $true }
  if ($answer.PSObject.Properties['exceptionDetails']) { throw "In the page: $($answer.exceptionDetails | ConvertTo-Json -Depth 5 -Compress)" }
  if ($answer.result.PSObject.Properties['value']) { return $answer.result.value }
}

# In the page before the app's own code: nothing but reads gets out.
$ReadOnly = @'
(() => {
  localStorage.setItem('church-hub:usage-data-answer', 'declined')
  const refused = (window.__refused = {})
  const refuse = (what) => { refused[what] = (refused[what] || 0) + 1 }
  const isRead = (method) => /^(get|head)$/i.test(method || 'GET')
  const fetchIt = window.fetch.bind(window)
  window.fetch = (input, init) => {
    const method = (init && init.method) || (input instanceof Request ? input.method : 'GET')
    if (isRead(method)) return fetchIt(input, init)
    refuse(method + ' ' + new URL(input instanceof Request ? input.url : input, location.href).pathname)
    return Promise.resolve(new Response('{"error":"read only"}', { status: 403, headers: { 'Content-Type': 'application/json' } }))
  }
  const open = XMLHttpRequest.prototype.open
  XMLHttpRequest.prototype.open = function (method, ...rest) {
    if (!isRead(method)) { refuse(method + ' (XHR)'); throw new Error('read only') }
    return open.call(this, method, ...rest)
  }
  navigator.sendBeacon = () => true
  const READS = /^(ping|pong|music_get_state)$/
  const send = WebSocket.prototype.send
  WebSocket.prototype.send = function (data) {
    let type = 'binary'
    try { type = JSON.parse(data).type } catch {}
    if (READS.test(type)) return send.call(this, data)
    refuse('message ' + type)
  }
})()
'@

# How long a screen takes to show its content, opened as from the sidebar.
$Timing = @'
window.__openScreen = (path, ready, many) => new Promise((resolve) => {
  const count = () => document.querySelectorAll('*').length
  const isReady = () => location.pathname === path && document.querySelectorAll(ready).length >= many
  const from = performance.now()
  let last = from, readyAt = null
  const samples = []
  const look = () => {
    last = performance.now()
    samples.push([last, count()])
    if (readyAt === null && isReady()) readyAt = last
  }
  const observer = new MutationObserver(look)
  observer.observe(document.body, { childList: true, subtree: true })
  window.__TSR_ROUTER__.history.push(path)
  const timer = setInterval(() => {
    const now = performance.now()
    if ((readyAt === null || now - last < 300) && now - from < 8000) return
    clearInterval(timer)
    observer.disconnect()
    if (readyAt === null) return resolve(null)
    const whole = samples.find((s) => s[1] >= count() * 0.95) || [from]
    resolve(Math.round(Math.max(whole[0], readyAt) - from))
  }, 25)
})
// From the last letter typed to the last change of the list.
window.__watchSearch = () => {
  const seen = { letter: 0, change: 0, keys: [] }
  addEventListener('input', () => { seen.letter = performance.now() }, true)
  new MutationObserver(() => { seen.change = performance.now() }).observe(document.body, { childList: true, subtree: true, characterData: true })
  new PerformanceObserver((list) => { for (const e of list.getEntries()) if (e.name === 'keydown') seen.keys.push(e.duration) }).observe({ type: 'event', durationThreshold: 16 })
  window.__search = seen
}
window.__searchDone = () => new Promise((resolve) => {
  const from = performance.now()
  const timer = setInterval(() => {
    const now = performance.now(), s = window.__search
    if (now - Math.max(s.change, s.letter) < 700 && now - from < 8000) return
    clearInterval(timer)
    resolve({ results: Math.round(Math.max(0, s.change - s.letter)), letter: Math.max(0, ...s.keys) })
  }, 50)
})
// What a song page asks for: the song, its versions, its likes.
window.__askSongs = async (howMany) => {
  const read = async (path) => (await (await fetch(path)).json()).data
  const list = await read('/api/songs?limit=2000')
  const songs = list.songs
  const step = Math.max(1, Math.floor(songs.length / howMany))
  const took = []
  for (let i = 0; i < songs.length && took.length < howMany; i += step) {
    const from = performance.now()
    await Promise.all(['', '/group', '/similar'].map(async (part) => {
      const answer = await fetch('/api/songs/' + songs[i].id + part)
      if (!answer.ok) throw new Error('song' + part + ': ' + answer.status)
      await answer.text()
    }))
    took.push(performance.now() - from)
  }
  return took.map(Math.round)
}
'@

# --- Measuring ----------------------------------------------------------------

function Get-Median($values) {
  $sorted = @($values | Sort-Object)
  if ($sorted.Count -eq 0) { return $null }
  $sorted[[int][math]::Floor($sorted.Count / 2)]
}
function Format-Seconds($ms) {
  if ($null -eq $ms) { return 'not shown' }
  ([double]$ms / 1000).ToString('0.00', [Globalization.CultureInfo]::InvariantCulture) + ' s'
}

$table = New-Object 'System.Collections.Generic.List[object]'
function Add-Line([string]$what, [string]$first, [string]$then) { $table.Add([pscustomobject]@{ What = $what; First = $first; Then = $then }) }

# At rest first: the app as it is, before the hidden browser asks it anything.
$serverId = Get-ServerId
$before = @(Get-AppRows @(Get-ProcessRows) $serverId)
$watch = [Diagnostics.Stopwatch]::StartNew()
Start-Sleep -Seconds $RestSeconds
$after = @(Get-AppRows @(Get-ProcessRows) $serverId)
$took = $watch.Elapsed.TotalSeconds
$cpu = 0.0
foreach ($r in $after) { foreach ($b in $before) { if ($b.Id -eq $r.Id) { $cpu += $r.Cpu - $b.Cpu } } }
$memory = ($after | Measure-Object -Property Mb -Sum).Sum
$serverMb = ($after | Where-Object { $_.Id -eq $serverId }).Mb
$version = ''
if ($OnWindows) {
  $exe = (Get-Process -Id $after[0].Id).Path
  if ($exe) { $version = (Get-Item $exe).VersionInfo.ProductVersion }
}

# Signs in as the app's own window does on this PC.
$api = "http://127.0.0.1:$Port"
$users = Invoke-RestMethod "$api/api/auth/local-users"
$admin = $users.data | Where-Object { $_.isSuperAdmin } | Select-Object -First 1
try {
  $login = Invoke-RestMethod "$api/api/auth/login" -Method Post -ContentType 'application/json' -Body (@{ userId = $admin.id } | ConvertTo-Json)
} catch {
  throw "The app doesn't let its administrator in without a password on this PC, so its screens can't be opened: $($_.Exception.Message)"
}

$profileDir = Join-Path ([IO.Path]::GetTempPath()) ('church-hub-speed-' + [guid]::NewGuid())
$null = New-Item -ItemType Directory $profileDir
$hidden = $null
try {
  $options = @(
    '--headless=new', '--remote-debugging-port=0', "--user-data-dir=`"$profileDir`"", '--window-size=1440,900',
    '--no-first-run', '--no-default-browser-check', '--disable-extensions', '--disable-sync', '--disable-background-networking', '--mute-audio',
    '--host-resolver-rules="MAP * ~NOTFOUND, EXCLUDE localhost, EXCLUDE 127.0.0.1"', 'about:blank'
  )
  $hidden = Start-Process -FilePath (Find-Browser) -ArgumentList $options -PassThru
  $portFile = Join-Path $profileDir 'DevToolsActivePort'
  for ($i = 0; $i -lt 100 -and -not (Test-Path $portFile); $i++) { Start-Sleep -Milliseconds 100 }
  if (-not (Test-Path $portFile)) { throw 'The hidden browser did not start.' }
  Start-Sleep -Milliseconds 300
  $debugPort = @(Get-Content $portFile)[0]
  $pages = Invoke-RestMethod "http://127.0.0.1:$debugPort/json/list"
  $page = $pages | Where-Object { $_.type -eq 'page' } | Select-Object -First 1
  $script:Socket = New-Object Net.WebSockets.ClientWebSocket
  $null = $script:Socket.ConnectAsync([uri]$page.webSocketDebuggerUrl, $Wait).GetAwaiter().GetResult()

  $null = Send-Command 'Network.setCookie' @{ name = 'user_auth'; value = $login.token; url = $App; httpOnly = $true }
  $null = Send-Command 'Page.enable'
  $null = Send-Command 'Page.addScriptToEvaluateOnNewDocument' @{ source = $ReadOnly }
  $null = Send-Command 'Page.navigate' @{ url = "$App/settings/about" }
  # As in use: the app has been open a while, and has its pages loaded ahead.
  for ($i = 0; $i -lt 100; $i++) {
    if (Invoke-Page 'Boolean(window.__TSR_ROUTER__ && window.__refused && document.querySelector("main a, main button"))') { break }
    Start-Sleep -Milliseconds 200
  }
  Start-Sleep -Seconds 8
  Invoke-Page $Timing

  # Each from a small page, so nothing of the one before counts as its own.
  function Open-Screen($screen) {
    $null = Invoke-Page '__openScreen("/settings/about", "main button", 1)'
    Invoke-Page ('__openScreen({0}, {1}, {2})' -f ($screen.Path | ConvertTo-Json), ($screen.Ready | ConvertTo-Json), $screen.Many)
  }
  $opened = @{}
  for ($round = 1; $round -le $Rounds; $round++) {
    foreach ($screen in $Screens) {
      $ms = Open-Screen $screen
      if (-not $opened.ContainsKey($screen.Name)) { $opened[$screen.Name] = @() }
      $opened[$screen.Name] += , $ms
    }
  }
  foreach ($screen in $Screens) {
    $all = @($opened[$screen.Name])
    Add-Line "$($screen.Name) opens" (Format-Seconds $all[0]) (Format-Seconds (Get-Median @($all | Select-Object -Skip 1)))
  }

  $null = Open-Screen $Screens[0]
  $isInField = Invoke-Page '(() => { const f = document.querySelector("main input[type=search], main input[type=text], main input:not([type])"); if (f) f.focus(); __watchSearch(); return !!f && document.activeElement === f })()'
  if ($isInField) {
    foreach ($letter in $Word.ToCharArray()) {
      $key = [string]$letter
      $null = Send-Command 'Input.dispatchKeyEvent' @{ type = 'keyDown'; key = $key; text = $key; unmodifiedText = $key }
      $null = Send-Command 'Input.dispatchKeyEvent' @{ type = 'keyUp'; key = $key }
      Start-Sleep -Milliseconds 120
    }
    $search = Invoke-Page '__searchDone()'
    Add-Line "Song search `"$Word`": results after the last letter" (Format-Seconds $search.results) ''
    Add-Line 'Song search: the slowest letter shows' (Format-Seconds $search.letter) ''
  }

  $songs = @(Invoke-Page "__askSongs($SongsAsked)")
  $slow = @($songs | Where-Object { $_ -gt $SlowMs }).Count
  Add-Line "A song's data, $($songs.Count) songs" (Format-Seconds $songs[0]) (Format-Seconds (Get-Median $songs))
  Add-Line "  the slowest; over $SlowMs ms" (Format-Seconds ($songs | Measure-Object -Maximum).Maximum) "$slow of $($songs.Count)"
  $refused = Invoke-Page 'JSON.stringify(window.__refused)'
} finally {
  if ($script:Socket) {
    try { $null = Send-Command 'Browser.close' } catch { }
    $script:Socket.Dispose()
  }
  if ($hidden) {
    if (-not $hidden.WaitForExit(5000)) { Stop-Process -Id $hidden.Id -Force -ErrorAction SilentlyContinue }
  }
  for ($i = 0; $i -lt 10 -and (Test-Path $profileDir); $i++) {
    Start-Sleep -Milliseconds 300
    Remove-Item $profileDir -Recurse -Force -ErrorAction SilentlyContinue
  }
}

$culture = [Globalization.CultureInfo]::InvariantCulture
Add-Line 'At rest: CPU, of one core' ((100 * $cpu / $took).ToString('0.0', $culture) + ' %') ''
Add-Line 'At rest: memory (server alone)' ($memory.ToString('0', $culture) + ' MB') ('(' + $serverMb.ToString('0', $culture) + ' MB)')

Write-Output ''
Write-Output "Church Hub $version, $([Environment]::ProcessorCount) cores, $(Get-Date -Format 'yyyy-MM-dd HH:mm')"
Write-Output ('{0,-52}{1,12}{2,12}' -f '', 'first', 'then')
foreach ($line in $table) { Write-Output ('{0,-52}{1,12}{2,12}' -f $line.What, $line.First, $line.Then) }
Write-Output 'Slides on the projector: not measured, it would show one. Nothing was saved or shown.'
Write-Verbose "Refused in the hidden browser: $refused"
