# Starts the real program with a small fix, and then with one whose pages don't work. Run by the "Native part"
# workflow, with a signing key made for that run and thrown away. Never on a PC where Barnacle is in use: it closes it. The program itself writes down how each one went (memory.json).
$ErrorActionPreference = "Stop"
$conf = Get-Content src-tauri/tauri.conf.json -Raw | ConvertFrom-Json
$v = $conf.version
$dir = Join-Path $env:LOCALAPPDATA "$($conf.identifier)/fixes"
$exe = Resolve-Path "src-tauri/target/release/ic-voyage-tools.exe"
Remove-Item $dir -Recurse -Force -ErrorAction SilentlyContinue
New-Item -ItemType Directory -Path $dir | Out-Null

function Add-Fix([int] $n, [string] $pages) {
  node scripts/pack-fix.mjs $n github "$dir/$v-$n.fix" $pages
  if ($LASTEXITCODE -ne 0) { throw "Fix $n couldn't be packed." }
  npx tauri signer sign "$dir/$v-$n.fix" | Out-Null
  if ($LASTEXITCODE -ne 0) { throw "Fix $n couldn't be signed." }
  Move-Item "$dir/$v-$n.fix.sig" "$dir/$v-$n.sig"
}
function Get-Memory { if (Test-Path "$dir/memory.json") { Get-Content "$dir/memory.json" -Raw | ConvertFrom-Json } }
function Wait-Until([scriptblock] $done, [int] $seconds, [string] $what) {
  for ($i = 0; $i -lt $seconds; $i++) { if (& $done) { Write-Host "OK: $what ($i s)"; return }; Start-Sleep 1 }
  Get-ChildItem $dir | Out-Host; Get-Memory | ConvertTo-Json | Out-Host
  throw "Not in ${seconds} s: $what"
}
function Stop-App { Get-Process ic-voyage-tools -ErrorAction SilentlyContinue | Stop-Process -Force; Start-Sleep 2 }

try {
  Add-Fix 1 "dist"
  Start-Process $exe
  Wait-Until { (Get-Memory).good -eq 1 } 45 "the pages of a small fix start and say they work"
  Stop-App

  New-Item -ItemType Directory -Path "$env:RUNNER_TEMP/broken" -Force | Out-Null
  Set-Content "$env:RUNNER_TEMP/broken/index.html" "<!doctype html><title>Barnacle</title><p>broken</p>"
  Add-Fix 2 "$env:RUNNER_TEMP/broken"
  $first = (Start-Process $exe -PassThru).Id
  Wait-Until { (Get-Memory).bad -contains 2 } 90 "pages that never start are given up"
  Wait-Until { Get-Process ic-voyage-tools -ErrorAction SilentlyContinue | Where-Object Id -ne $first } 20 "and Barnacle starts again without them"
  if ((Get-Memory).good -ne 1) { throw "The fix that worked was forgotten." }
} finally {
  Stop-App
  Remove-Item $dir -Recurse -Force -ErrorAction SilentlyContinue
}
