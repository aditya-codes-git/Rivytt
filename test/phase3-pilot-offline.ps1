$ErrorActionPreference = 'Stop'
$scriptPath = (Get-Location).Path
if (!(Test-Path -LiteralPath (Join-Path $scriptPath 'test/phase3-pilot.mjs'))) {
  throw 'Run this script from the Rivytt repository root.'
}
$fixture = Join-Path ([IO.Path]::GetTempPath()) ('rivytt-frozen-offline-' + [guid]::NewGuid().ToString('N'))
New-Item -ItemType Directory -Path $fixture | Out-Null
Copy-Item -LiteralPath test/phase3-pilot.mjs,test/phase3-pilot.test.mjs -Destination $fixture
$oldTemp = $env:TEMP
$oldTmp = $env:TMP
Push-Location $fixture
try {
  $env:TEMP = $fixture
  $env:TMP = $fixture
  node --permission "--allow-fs-read=$fixture" "--allow-fs-write=$fixture" --test --test-isolation=none phase3-pilot.test.mjs
  if ($LASTEXITCODE) { throw "Restricted pilot checks failed: $LASTEXITCODE" }
  Write-Output "Offline receipts: $fixture"
} finally {
  Pop-Location
  $env:TEMP = $oldTemp
  $env:TMP = $oldTmp
}
