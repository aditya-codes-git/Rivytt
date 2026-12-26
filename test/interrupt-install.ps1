param([Parameter(Mandatory)][string]$Candidate)
$ErrorActionPreference='Stop'
$installer=(Resolve-Path -LiteralPath (Join-Path $Candidate 'Install-Rivytt.ps1')).Path
$root=New-Item -ItemType Directory -Path (Join-Path '.desktop' ('upgrade-'+[guid]::NewGuid().ToString('N')))
$prior=New-Item -ItemType Directory -Path (Join-Path $root.FullName 'prior')
$sentinel=Join-Path $prior.FullName 'data.txt'
Set-Content -LiteralPath $sentinel -Value 'retain'
$before=(Get-FileHash -LiteralPath $sentinel).Hash
$proc=Start-Process -WindowStyle Hidden -PassThru -FilePath (Get-Process -Id $PID).Path -ArgumentList @('-NoProfile','-File',('"'+$installer+'"'),'-NoShortcuts','-Destination',('"'+$root.FullName+'"'))
$deadline=(Get-Date).AddSeconds(60)
while(!$proc.HasExited -and (Get-Date) -lt $deadline){
  $stage=Get-ChildItem -LiteralPath $root.FullName -Directory -Filter '*.incomplete'
  if($stage -and (Get-ChildItem -LiteralPath $stage.FullName -File -Recurse | Select-Object -First 1)){
    $proc.Kill()
    $proc.WaitForExit()
    break
  }
  Start-Sleep -Milliseconds 20
}
if(!$stage -or !(Test-Path -LiteralPath $stage.FullName) -or @(Get-ChildItem -LiteralPath $root.FullName -Directory).Count -ne 2){throw 'Unexpected promotion'}
$retry=& $installer -Destination $root.FullName -NoShortcuts | ConvertFrom-Json
if($retry.shortcuts -or !(Test-Path -LiteralPath $retry.installed) -or (Get-FileHash -LiteralPath $sentinel).Hash -ne $before){throw 'Prior state changed or retry failed'}
Write-Output "Interrupted stage retained, retry installed, prior sentinel intact. $($root.FullName)"
