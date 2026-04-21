param(
  [string]$ProjectRoot = $PSScriptRoot
)

$ErrorActionPreference = "Stop"

$root = (Resolve-Path $ProjectRoot).Path
$sdkRoot = "C:\Users\Amar\Documents\android-sdk"
$javaHome = "C:\Users\Amar\AppData\Local\Programs\Microsoft\jdk-17.0.10.7-hotspot"
$androidRoot = Join-Path $root "android-apk"
$distRoot = Join-Path $root "dist"
$buildRoot = Join-Path $androidRoot "build"
$assetsRoot = Join-Path $androidRoot "assets"
$srcRoot = Join-Path $androidRoot "src"
$resRoot = Join-Path $androidRoot "res"
$manifestPath = Join-Path $androidRoot "AndroidManifest.xml"
$mobileHtml = Join-Path $distRoot "arcade-vault-mobile.html"
$iconSource = Join-Path $root "assets\icon-192.png"
$iconDestDir = Join-Path $resRoot "drawable"
$iconDest = Join-Path $iconDestDir "ic_launcher.png"
$androidJar = Join-Path $sdkRoot "platforms\android-34\android.jar"
$aapt2 = Join-Path $sdkRoot "build-tools\34.0.0\aapt2.exe"
$aapt = Join-Path $sdkRoot "build-tools\34.0.0\aapt.exe"
$d8 = Join-Path $sdkRoot "build-tools\34.0.0\d8.bat"
$zipalign = Join-Path $sdkRoot "build-tools\34.0.0\zipalign.exe"
$apksigner = Join-Path $sdkRoot "build-tools\34.0.0\apksigner.bat"
$keytool = Join-Path $javaHome "bin\keytool.exe"
$javac = Join-Path $javaHome "bin\javac.exe"
$debugKeystore = Join-Path $androidRoot "debug.keystore"
$compiledRes = Join-Path $buildRoot "compiled-res.zip"
$classesDir = Join-Path $buildRoot "classes"
$dexDir = Join-Path $buildRoot "dex"
$unsignedApk = Join-Path $buildRoot "offline-arcade-unsigned.apk"
$alignedApk = Join-Path $buildRoot "offline-arcade-aligned.apk"
$outputApk = Join-Path $distRoot "offline-arcade-debug.apk"

function Invoke-External {
  param(
    [Parameter(Mandatory = $true)]
    [string]$FilePath,
    [Parameter(ValueFromRemainingArguments = $true)]
    [string[]]$Arguments
  )

  & $FilePath @Arguments
  if ($LASTEXITCODE -ne 0) {
    throw "Command failed ($LASTEXITCODE): $FilePath $($Arguments -join ' ')"
  }
}

foreach ($path in @($javaHome, $sdkRoot, $androidJar, $aapt2, $aapt, $d8, $zipalign, $apksigner, $javac, $keytool, $manifestPath, $srcRoot, $resRoot, $iconSource)) {
  if (-not (Test-Path $path)) {
    throw "Required path missing: $path"
  }
}

$env:JAVA_HOME = $javaHome
$env:ANDROID_SDK_ROOT = $sdkRoot
$env:ANDROID_HOME = $sdkRoot
$env:Path = "$javaHome\bin;$env:Path"

& (Join-Path $root "build-mobile-package.ps1") | Out-Null

New-Item -ItemType Directory -Force $distRoot, $buildRoot, $assetsRoot, $iconDestDir | Out-Null
Copy-Item $mobileHtml (Join-Path $assetsRoot "arcade-vault-mobile.html") -Force
Copy-Item $iconSource $iconDest -Force

if (Test-Path $compiledRes) { Remove-Item $compiledRes -Force }
if (Test-Path $classesDir) { Remove-Item $classesDir -Recurse -Force }
if (Test-Path $dexDir) { Remove-Item $dexDir -Recurse -Force }
if (Test-Path $unsignedApk) { Remove-Item $unsignedApk -Force }
if (Test-Path $alignedApk) { Remove-Item $alignedApk -Force }
if (Test-Path $outputApk) { Remove-Item $outputApk -Force }

New-Item -ItemType Directory -Force $classesDir, $dexDir | Out-Null

Invoke-External $aapt2 "compile" "--dir" $resRoot "-o" $compiledRes
Invoke-External $aapt2 `
  "link" `
  "-o" $unsignedApk `
  "-I" $androidJar `
  "--manifest" $manifestPath `
  "-A" $assetsRoot `
  "--min-sdk-version" "24" `
  "--target-sdk-version" "34" `
  "--version-code" "1" `
  "--version-name" "1.0" `
  $compiledRes

$javaFiles = Get-ChildItem $srcRoot -Recurse -Filter *.java | Select-Object -ExpandProperty FullName
Invoke-External $javac "-encoding" "UTF-8" "--release" "8" "-classpath" $androidJar "-d" $classesDir $javaFiles
$classFiles = Get-ChildItem $classesDir -Recurse -Filter *.class | Select-Object -ExpandProperty FullName
Invoke-External $d8 "--lib" $androidJar "--output" $dexDir $classFiles

Push-Location $dexDir
try {
  Invoke-External $aapt "add" $unsignedApk "classes.dex"
} finally {
  Pop-Location
}

if (-not (Test-Path $debugKeystore)) {
  Invoke-External $keytool `
    "-genkeypair" `
    "-keystore" $debugKeystore `
    "-storepass" "android" `
    "-keypass" "android" `
    "-alias" "androiddebugkey" `
    "-dname" "CN=Android Debug,O=Android,C=US" `
    "-keyalg" "RSA" `
    "-keysize" "2048" `
    "-validity" "10000"
}

Invoke-External $zipalign "-f" "4" $unsignedApk $alignedApk
Invoke-External $apksigner `
  "sign" `
  "--ks" $debugKeystore `
  "--ks-pass" "pass:android" `
  "--key-pass" "pass:android" `
  "--out" $outputApk `
  $alignedApk
Invoke-External $apksigner "verify" "--verbose" $outputApk

Write-Host "Created APK: $outputApk"
