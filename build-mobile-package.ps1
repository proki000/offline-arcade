param(
  [string]$Root = $PSScriptRoot
)

$rootPath = (Resolve-Path $Root).Path
$distPath = Join-Path $rootPath "dist"
$singleFilePath = Join-Path $distPath "arcade-vault-mobile.html"
$packagePath = Join-Path $distPath "offline-arcade-pwa-package"
$zipPath = Join-Path $distPath "offline-arcade-pwa-package.zip"

New-Item -ItemType Directory -Force $distPath | Out-Null

$indexHtml = Get-Content (Join-Path $rootPath "index.html") -Raw
$styles = Get-Content (Join-Path $rootPath "css/styles.css") -Raw
$scriptMatches = [regex]::Matches($indexHtml, '<script\s+defer\s+src="\.\/([^"]+)"></script>')
$scriptOrder = $scriptMatches | ForEach-Object { $_.Groups[1].Value }
$inlineScripts = ($scriptOrder | ForEach-Object {
  Get-Content (Join-Path $rootPath $_) -Raw
}) -join "`r`n`r`n"

$indexHtml = $indexHtml -replace '<link rel="stylesheet" href="./css/styles.css">\s*', "<style>`r`n$styles`r`n</style>`r`n"
$indexHtml = [regex]::Replace($indexHtml, '(?ms)(\s*<script\s+defer\s+src="\.\/[^"]+"></script>)+', "`r`n  <script>`r`n$inlineScripts`r`n  </script>", 1)
$indexHtml = $indexHtml -replace '<link rel="manifest" href="./manifest.webmanifest">\s*', ""
$indexHtml = $indexHtml -replace '<link rel="apple-touch-icon" href="./assets/icon-192.png">\s*', ""

Set-Content -Path $singleFilePath -Value $indexHtml -Encoding UTF8

if (Test-Path $packagePath) {
  Remove-Item $packagePath -Recurse -Force
}
New-Item -ItemType Directory -Force $packagePath | Out-Null
Get-ChildItem $rootPath -Force | Where-Object { $_.Name -ne "dist" } | ForEach-Object {
  Copy-Item $_.FullName -Destination $packagePath -Recurse -Force
}

if (Test-Path $zipPath) {
  Remove-Item $zipPath -Force
}
Compress-Archive -Path (Join-Path $packagePath "*") -DestinationPath $zipPath -Force

Write-Host "Created single-file build: $singleFilePath"
Write-Host "Created hosted package:   $zipPath"
