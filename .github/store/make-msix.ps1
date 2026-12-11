# Builds the Microsoft Store package (MSIX) from the Store edition of the app.
# Run by the "Build app" workflow (store job). Needs the Windows SDK (on GitHub's Windows runners).
param(
  [Parameter(Mandatory = $true)] [string] $IdentityName,
  [Parameter(Mandatory = $true)] [string] $Publisher,
  [Parameter(Mandatory = $true)] [string] $PublisherName,
  [string] $DisplayName = "IC's Voyage Tools"
)
$ErrorActionPreference = "Stop"

$conf = Get-Content app/src-tauri/tauri.conf.json -Raw | ConvertFrom-Json
# Store versions have four numbers, the last one 0: 1.3.3 → 1.3.3.0
$v = $conf.version
if ($v -notmatch '^\d+\.\d+\.\d+$') { throw "The Store needs a plain version like 1.3.3 (this is '$v')." }
$version = "$v.0"

$exe = "app/src-tauri/target/release/ic-voyage-tools.exe"
if (-not (Test-Path $exe)) { throw "The app wasn't built: $exe is missing." }

# The package's folder: the program, its icons, and the manifest
$layout = "msix-layout"
Remove-Item $layout -Recurse -Force -ErrorAction SilentlyContinue
New-Item -ItemType Directory -Path "$layout/Assets" | Out-Null
Copy-Item $exe "$layout/"
Copy-Item "app/src-tauri/icons/store/*.png" "$layout/Assets/"

$escape = { param($s) [System.Security.SecurityElement]::Escape($s) }
$manifest = (Get-Content .github/store/AppxManifest.template.xml -Raw).
  Replace("{{IDENTITY_NAME}}", (& $escape $IdentityName)).
  Replace("{{PUBLISHER}}", (& $escape $Publisher)).
  Replace("{{PUBLISHER_NAME}}", (& $escape $PublisherName)).
  Replace("{{DISPLAY_NAME}}", (& $escape $DisplayName)).
  Replace("{{VERSION}}", $version)
Set-Content -Path "$layout/AppxManifest.xml" -Value $manifest -Encoding UTF8

# Microsoft's packaging tool, from the newest Windows SDK on the machine
$makeappx = Get-ChildItem "${env:ProgramFiles(x86)}\Windows Kits\10\bin\*\x64\makeappx.exe" |
  Sort-Object { [version]($_.Directory.Parent.Name) } -Descending | Select-Object -First 1
if (-not $makeappx) { throw "makeappx.exe (Windows SDK) wasn't found." }
Write-Host "Using $($makeappx.FullName)"

New-Item -ItemType Directory -Path store-out -Force | Out-Null
$out = "store-out/ICVoyageTools_$($version)_x64.msix"
& $makeappx.FullName pack /o /d $layout /p $out
if ($LASTEXITCODE -ne 0) { throw "makeappx couldn't build the package." }
Write-Host "Built $out (version $version). Upload it in Partner Center: your app › Submission › Packages."
