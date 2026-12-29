/**
 * What Windows' firewall does with phones that connect to a program, as
 * 'blocked', 'allowed' or 'unknown' (no rule: it never asked). While its
 * question is open it says 'blocked': Windows makes the Block rules as it asks.
 *
 * It is read through the firewall's COM interface, open to every user:
 * Get-NetFirewallRule refuses one who isn't an administrator. Its values are
 * numbers, the same in every Windows language: direction 1 is inbound,
 * action 0 is Block and 1 Allow, protocol 6 is TCP, 17 UDP and 256 any, and
 * profiles are bit masks (domain 1, private 2, public 4). A phone needs both:
 * the page comes over TCP, its encrypted link over UDP (docs/direct-link.md).
 * Windows' own question lets in both, or neither.
 *
 * Only the church network's profile counts (CHURCH_HUB_NETWORK, its
 * adapter's name): with a VPN on a public network, allowing private networks
 * alone leaves a Block rule for public ones. When Windows doesn't list that
 * network, every profile in use has to agree. The rule's program is compared
 * as a full path, ignoring case and expanding %ProgramFiles%-style
 * variables, as Windows does.
 */
export const FIREWALL_SCRIPT = `
$ErrorActionPreference = 'Stop'
$program = [IO.Path]::GetFullPath($env:CHURCH_HUB_PROGRAM)
$policy = New-Object -ComObject HNetCfg.FwPolicy2
$all = @($policy.Rules)
if ($all.Count -eq 0) { throw 'no firewall rule is readable' }
$rules = @($all | Where-Object {
  $_.Enabled -and $_.Direction -eq 1 -and $_.ApplicationName -and (6, 17, 256 -contains $_.Protocol)
} | Where-Object {
  try { [IO.Path]::GetFullPath([Environment]::ExpandEnvironmentVariables($_.ApplicationName)) -ieq $program } catch { $false }
})
$current = @(1, 2, 4 | Where-Object { $_ -band $policy.CurrentProfileTypes })
if ($env:CHURCH_HUB_NETWORK) {
  try {
    $category = [int](Get-NetConnectionProfile -InterfaceAlias $env:CHURCH_HUB_NETWORK).NetworkCategory
    $current = @(@(4, 2, 1)[$category])
  } catch { }
}
$answers = @($current | ForEach-Object {
  $one = $_
  $ways = @(6, 17 | ForEach-Object {
    $protocol = $_
    $actions = @($rules | Where-Object { ($_.Profiles -band $one) -and ($protocol, 256 -contains $_.Protocol) } | ForEach-Object { $_.Action })
    if (-not $policy.FirewallEnabled($one)) { 'allowed' }
    elseif ($policy.BlockAllInboundTraffic($one) -or $actions -contains 0) { 'blocked' }
    elseif ($actions -contains 1 -or $policy.DefaultInboundAction($one) -eq 1) { 'allowed' }
    else { 'unknown' }
  } | Select-Object -Unique)
  if ($ways -contains 'blocked') { 'blocked' }
  elseif ($ways.Count -eq 1) { $ways[0] }
  else { 'unknown' }
} | Select-Object -Unique)
if ($answers.Count -eq 1) { $answers[0] } else { 'unknown' }
`
