param([Parameter(Mandatory)][string]$Candidate)
$ErrorActionPreference='Stop'
$root=New-Item -ItemType Directory -Path (Join-Path '.desktop' ('uninstall-'+[guid]::NewGuid().ToString('N')))
$state=Join-Path $root.FullName 'history.json'
Set-Content -LiteralPath $state -Value 'synthetic owner data'
$hash=(Get-FileHash -LiteralPath $state).Hash
$install=& (Join-Path $Candidate 'Install-Rivytt.ps1') -Destination $root.FullName -NoShortcuts|ConvertFrom-Json
$dir=Split-Path -Parent $install.installed
if((Split-Path -Parent $dir) -ne $root.FullName){throw 'Installer escaped test root'}
$remove=Join-Path $Candidate 'Uninstall-Rivytt.ps1'
$extra=Join-Path $dir 'owner.txt'
Set-Content -LiteralPath $extra -Value 'retain'
$blocked=$false
try{& $remove -InstallDirectory $dir -Confirm:$false}catch{if($_.Exception.Message -notmatch 'Unexpected file'){throw};$blocked=$true}
if(!$blocked -or !(Test-Path -LiteralPath $install.installed)){throw 'Unsafe removal'}
Remove-Item -LiteralPath $extra
& $remove -InstallDirectory $dir -WhatIf
if(!(Test-Path -LiteralPath $install.installed)){throw 'Preview changed files'}
& $remove -InstallDirectory $dir -Confirm:$false
if((Test-Path -LiteralPath $dir) -or (Get-FileHash -LiteralPath $state).Hash -ne $hash){throw 'Uninstall failed'}
Write-Output $root.FullName
